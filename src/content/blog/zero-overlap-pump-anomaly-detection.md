---
title: "When my model and factory alarms agreed on zero events"
subtitle: "GMM-routed Dual-Mode TimesNet on a factory hot-water pump"
date: 2026-11-26
description: "Six months of factory pump data, zero fault labels, two asymmetric TimesNet models, and why zero overlap with the plant's alarms was not a bug."
featuredNote: "undergrad thesis, end-to-end"
---

When I compared my anomaly model against the plant's existing alarm rule, the overlap cell printed 0. On a held-out month of 28,722 sensor windows, my model confirmed 28 anomaly windows. The factory rule flagged 286. Not one timestamp matched. A week of live production logs repeated the exact same split: 26 model flags against 58 threshold flags, zero overlap.

My first instinct was a bug. I assumed a misaligned clock or a bad operating-state route had blown up the comparison. Neither had happened. Both systems watched the same pump and answered two different questions.

This is the story of how my undergraduate thesis moved from one naive notebook model to a deployed anomaly detector on a real centrifugal pump. Along the way, exploratory data analysis broke almost every early assumption, and my defense committee made me cut the word "predictive" from the title. The public synthetic demo and architecture docs live in [gmm-routed-timesnet-moe-for-pump-anomaly-detection](https://github.com/srikresna/gmm-routed-timesnet-moe-for-pump-anomaly-detection). Raw factory records and plant identifiers stay private.

## Six sensors, zero labels

The machine is an end-suction centrifugal pump (Torishima CAR 40-125) driven by a 2.2 kW, 2,865 rpm three-phase motor. It circulates hot water inside an aseptic ultra-heating loop on a food-production line. That loop moves heat from steam to product through production, cleaning-in-place (CIP), and sterilization-in-place (SIP) cycles.

The plant already had sensors wired before I arrived. A dual-axis Turck Banner QM30VT2 sat on the bearing housing, paired with motor current from a PLC over Modbus RS-485. Every minute, six raw register channels landed in MySQL:

- `Ampere_HWP`: motor stator current (load proxy).
- `HWP_TEMP`: bearing-housing surface temperature.
- `HWP_XAV` and `HWP_ZAV`: axial (X) and radial (Z) RMS velocity (10 Hz to 1 kHz).
- `HWP_XHFA` and `HWP_ZHFA`: axial and radial high-frequency acceleration (1 to 4 kHz).

Across 176 days (June 5 to November 28, 2025), that gave me 252,270 one-minute rows. Two things most papers treat as free were missing: **confirmed fault labels** and **logged production modes**. Nobody had marked when a bearing wore down. Nobody had logged when an operator pushed the button for CIP.

The plant's existing rule checked each sensor alone against a static ceiling[^1]. That rule is simple to explain on a shop floor, yet it fails in three ways. It ignores cross-sensor patterns, triggers on single-minute spikes, and holds the same limit whether the pump cruises in production or runs hard during cleaning.

> If motor current spikes on a single sensor, does that prove the pump is failing?

That question came straight out of my thesis defense. The honest answer is no. A steam-supply dip or pressure swing upstream can move one channel without any mechanical fault in the pump. Framing the task honestly meant targeting unsupervised multivariate reconstruction: learn normal joint behavior, score windows that leave that manifold, and surface ==diagnostic support for inspection, not confirmed fault diagnosis==.

## How EDA broke one model

I did not start with a Mixture of Experts. My first prototype was one global TimesNet model fed with all active windows. I even ran early side notebooks testing forecasting (`pred_len > 0`) and proxy Remaining Useful Life. Five findings in the raw data dismantled that plan.

| Finding in 176 days of data | What broke under a naive setup | Design change it forced |
| :-- | :-- | :-- |
| Bimodal, skewed current (0 A idle, 1.85 A normal, 2.43 A high) | Mean/std scaling broke; Mahalanobis flagged 29.6% of rows as outliers | `RobustScaler` (median/IQR) plus two-stage GMM routing |
| Extreme regime imbalance (98.4% normal vs 1.6% high load) | One capacity either underfit normal runs or memorized rare high-load bursts | Asymmetric Dual-Mode TimesNet: Model B 27x smaller |
| Shutdown gaps and 0.42% missing values | Plain sliding windows bridged off/on jumps into fake transients | Gap-aware windowing (drop any window with gap > 5 min) |
| Multi-scale FFT cycles (24 h thermal, ~9-day runs) plus velocity drift | Fixed 1D kernels missed nested intra- and inter-period structure | TimesNet (FFT + 2D Inception), no aggressive detrending |
| Spurious raw correlations from IDLE/RUNNING switching | Raw `Ampere` vs `XHFA` hit r = 0.948, hiding true regime coupling | Keep all 6 channels, route per state, model joint shape |

The correlation trap hurt the most to unlearn. Across the full export, every pair looked tightly coupled (r = 0.705 to 0.995). Meanwhile, ==robust Mahalanobis distance marked 74,731 rows (29.6%) as outliers=={{Almost a third of a healthy factory pump flagged as abnormal is a dead giveaway that your model is seeing operating modes, not faults.}}. Partial correlation told a different story. Controlling for the other channels, `Ampere_HWP` versus `HWP_XHFA` dropped from 0.948 to 0.207. `Ampere_HWP` versus `HWP_TEMP` flipped sign from +0.705 to -0.539. The tight coupling was mostly an on/off confounder. Inside steady `NORMAL_LOAD`, `Ampere_HWP` and `HWP_TEMP` correlated at just 0.174. Under `HIGH_LOAD`, `HWP_XAV` and `HWP_ZAV` tightened to 0.944.

Temporal checks brought a second warning. Both velocity channels drifted upward across six months (`HWP_XAV` +14.48%, `HWP_ZAV` +13.04%, both p = 0.007) and failed stationarity tests under ADF and KPSS. I skipped heavy differencing on purpose. As Liu et al. showed for non-stationary series, aggressive stationarization strips out the exact shifts an anomaly detector must catch. I also kept outliers inside the training split and zero-filled residual missing values after scaling instead of interpolating synthetic readings.

Scaling used `RobustScaler` fitted only on the chronological training split (June 5 to September 30, 2025)[^2]. Validation and test rows never touched the scaler parameters.

## Two stages, two models

Without a PLC mode log, I inferred operating state from `Ampere_HWP` in two stages:

1. **Stage 1 (IDLE cutoff):** fit a three-component Gaussian Mixture Model on the full current distribution (means 0.0001 A, 1.8484 A, and 2.4291 A). Set the IDLE boundary at the midpoint of the two lowest means: 0.9243 A. That removed 51,419 off-state rows.
2. **Stage 2 (active router):** fit a second three-component GMM on the remaining 196,815 active rows (`Ampere > 0.9243 A`). Sorting the means cleanly separated `LOW_LOAD` (1.4985 A, 1.69%, treated as transition), `NORMAL_LOAD` (1.8546 A, 96.65%), and `HIGH_LOAD` (2.4295 A, 1.67%).

At inference time, midpoint boundaries (1.6766 A and 2.1420 A) recompute directly from the saved GMM means. Nothing is hardcoded. `IDLE` and `TRANSITION` windows skip neural inference and log `anomaly_score = 0`. Only steady-state `NORMAL_LOAD` and `HIGH_LOAD` windows reach an expert.

<figure class="figure-block">
  <div class="figure-scroll">
    <svg class="figure" viewBox="0 0 660 248" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1" role="img" aria-label="Two-stage GMM router dispatching steady-state windows to asymmetric TimesNet experts">
      <rect x="2" y="96" width="112" height="54" rx="4" fill="none"/>
      <text x="58" y="119" text-anchor="middle" stroke="none">6 sensors</text>
      <text x="58" y="137" text-anchor="middle" class="dim" stroke="none">RobustScaler</text>
      <line x1="114" y1="123" x2="142" y2="123" stroke-linecap="round"/>
      <polygon points="144,123 138,120 138,126" fill="currentColor" stroke="none"/>
      <rect x="144" y="96" width="124" height="54" rx="4" fill="currentColor" fill-opacity="0.06"/>
      <text x="206" y="119" text-anchor="middle" stroke="none">2-stage GMM</text>
      <text x="206" y="137" text-anchor="middle" class="dim" stroke="none">Ampere router</text>
      <line x1="206" y1="96" x2="206" y2="48" stroke-dasharray="1 3" stroke-linecap="round"/>
      <line x1="206" y1="48" x2="306" y2="48" stroke-dasharray="1 3" stroke-linecap="round"/>
      <polygon points="308,48 302,45 302,51" fill="currentColor" stroke="none"/>
      <rect x="308" y="24" width="228" height="46" rx="4" fill="none" stroke-dasharray="1 3"/>
      <text x="422" y="44" text-anchor="middle" stroke="none">IDLE / TRANSITION</text>
      <text x="422" y="60" text-anchor="middle" class="dim" stroke="none">bypass, log score = 0</text>
      <line x1="268" y1="112" x2="306" y2="112" stroke-linecap="round"/>
      <polygon points="308,112 302,109 302,115" fill="currentColor" stroke="none"/>
      <rect x="308" y="88" width="228" height="50" rx="4" fill="none"/>
      <text x="422" y="109" text-anchor="middle" stroke="none">Model A (NORMAL_LOAD)</text>
      <text x="422" y="126" text-anchor="middle" class="dim" stroke="none">seq 96 · 1.17M · P99 0.08</text>
      <line x1="206" y1="150" x2="206" y2="188" stroke-linecap="round"/>
      <line x1="206" y1="188" x2="306" y2="188" stroke-linecap="round"/>
      <polygon points="308,188 302,185 302,191" fill="currentColor" stroke="none"/>
      <rect x="308" y="162" width="228" height="50" rx="4" fill="none"/>
      <text x="422" y="183" text-anchor="middle" stroke="none">Model B (HIGH_LOAD)</text>
      <text x="422" y="200" text-anchor="middle" class="dim" stroke="none">seq 32 · 43K · P99 0.91</text>
      <line x1="536" y1="112" x2="554" y2="112" stroke-linecap="round"/>
      <line x1="536" y1="188" x2="554" y2="188" stroke-linecap="round"/>
      <line x1="554" y1="112" x2="554" y2="188" stroke-linecap="round"/>
      <line x1="554" y1="150" x2="572" y2="150" stroke-linecap="round"/>
      <polygon points="574,150 568,147 568,153" fill="currentColor" stroke="none"/>
      <rect x="574" y="118" width="84" height="64" rx="4" fill="none"/>
      <text x="616" y="145" text-anchor="middle" stroke="none">N_min=5</text>
      <text x="616" y="164" text-anchor="middle" class="dim" stroke="none">filter</text>
      <text x="2" y="238" text-anchor="start" class="dim" stroke="none">deterministic hard MoE: each eligible window hits exactly one expert</text>
    </svg>
  </div>
  <figcaption>Read left to right: the dotted upper branch skips inactive or transitional windows before any neural forward pass runs.</figcaption>
</figure>

This acts as a deterministic hard Mixture of Experts. Router and experts train separately, and every active steady window hits one specialist.

Both experts use TimesNet (Wu et al., ICLR 2023). I picked it on benchmark evidence, not novelty. In TSLib (Wang et al., 2024), which implements 30 time-series models and benchmarks 13 deep backbones across five tasks, TimesNet led convolutional models on anomaly detection at 85.24% F1. Its mechanism fits periodic pump streams well: run FFT to pick the top `k` periods, fold the 1D series into period-aligned 2D tensors, run multi-scale 2D Inception convolutions across intra-period and inter-period axes, then unfold back to 1D.

Where the two experts differ is size. After chronological splitting (train June to September, validation October, test November) and gap-aware windowing, `NORMAL_LOAD` had 127,593 training windows. `HIGH_LOAD` had only 1,305. ==Giving Model B the same 1.17-million-parameter backbone would have memorized those 1,305 windows instead of learning their manifold=={{Shrinking Model B to 43,382 parameters (178 KB vs 4.6 MB for Model A) and cutting its window from 96 to 32 minutes matched how short CIP bursts actually run.}}. Model A reached validation MSE 0.006279 in 10 epochs. Model B hit its best validation MSE of 0.118599 at epoch 85 before early stopping at epoch 95.

Calibrating each state's 99th-percentile (P99) threshold separately on the October validation split exposed an **11.12x gap**: 0.082238 for `NORMAL_LOAD` versus 0.914628 for `HIGH_LOAD`. On the held-out November test set, a two-sided Mann-Whitney U test confirmed the two error distributions are distinct (`p = 1.01 × 10⁻²²⁹`)[^3]. One global threshold would either flood operators with false alarms on every cleaning cycle or go deaf during steady production.

<figure>
  <img src="/images/blog/pump-anomaly/state-error-distributions.png" alt="Two-panel histogram comparing NORMAL_LOAD and HIGH_LOAD test-set reconstruction errors and their P99 thresholds" width="1803" height="1144" loading="lazy" />
  <figcaption>Held-out November reconstruction errors across both regimes. Notice the horizontal scale changes by more than an order of magnitude between top and bottom panels.</figcaption>
</figure>

<details>
  <summary>Full Model A / Model B configuration and GitHub synthetic demo commands</summary>

| Parameter | Model A (NORMAL_LOAD) | Model B (HIGH_LOAD) |
| :-- | :-- | :-- |
| Window (`seq_len`) | 96 min | 32 min |
| Width (`d_model` / `d_ff`) | 32 / 32 | 16 / 16 |
| Depth (`e_layers` / `top_k` / kernels) | 2 / 3 / 6 | 1 / 2 / 4 |
| Trainable parameters | 1,172,710 (4.6 MB) | 43,382 (178 KB) |
| Optimizer & LR | Adam, 1e-4 | Adam, 5e-4 |
| Validation P99 threshold | 0.082238 | 0.914628 |

You can run the public synthetic reconstruction workflow (without proprietary factory records) from the repository:

```bash
REPO="https://github.com/srikresna/"
REPO="${REPO}gmm-routed-timesnet-moe-for-pump-anomaly-detection"
git clone "$REPO" pump-moe && cd pump-moe
python -m venv .venv && .venv/Scripts/activate
pip install -r requirements.txt
python scripts/generate_synthetic_data.py
python scripts/prepare_data.py
TIMESNET_EPOCHS=2 python scripts/train_model.py
python scripts/evaluate_model.py
```

</details>

## Why the overlap was zero

Single-minute spikes on rotating equipment are usually noise. Borrowing the event-level stance of Donut (Xu et al., 2018), I added a consistency filter requiring `N_min = 5` consecutive anomalous windows before confirming an alert. On the 28,722-window test set, that filter cut raw detections by 64%: from 77 raw windows (0.27%) down to **28 confirmed windows (0.10%)**. All 28 sat in `NORMAL_LOAD` and grouped into three discrete episodes (`ME-01`, `ME-02`, and `ME-03`, lasting 7 to 13 minutes each).

Next, I aligned those 28 windows against the plant's rule (`T_s = 1.30 * (mean + std)` sustained for 5 minutes). The plant rule fired 286 times, driven only by `HWP_XAV` (344 raw crossings) and `HWP_ZAV` (234 crossings). Overlap with my 28 confirmed windows: **zero**. Checking 7,974 aligned live timestamps from June 2026 repeated the result: 26 model flags against 58 plant-rule flags, **zero overlap**.

==Seeing zero overlap twice made me suspect a silent routing bug=={{My worst fear was that short high-load bursts had slipped into Model A, blowing up its error against the tight 0.082 threshold.}}. I pulled the raw input windows behind every live model-only flag. Mean motor current stayed between 1.8472 A and 1.8642 A, with peaks never passing 1.902 A. Every single row sat cleanly below the 1.906 A normal ceiling. No high-load leakage had occurred.

<figure class="figure-block">
  <div class="figure-scroll">
    <svg class="figure" viewBox="0 0 660 198" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1" role="img" aria-label="Comparison between single-sensor threshold exceedance and multivariate reconstruction error">
      <text x="2" y="16" text-anchor="start" class="dim" stroke="none">plant rule: 1.30 * (mean + std)</text>
      <text x="346" y="16" text-anchor="start" class="dim" stroke="none">Dual-Mode TimesNet: MSE &gt; P99</text>
      <rect x="2" y="28" width="308" height="128" rx="4" fill="none"/>
      <text x="16" y="54" text-anchor="start" stroke="none">judges 1 channel at a time</text>
      <text x="16" y="76" text-anchor="start" class="dim" stroke="none">XAV &gt; 3.430 mm/s -&gt; alarm</text>
      <text x="16" y="96" text-anchor="start" class="dim" stroke="none">ZAV &gt; 2.044 mm/s -&gt; alarm</text>
      <rect x="16" y="112" width="280" height="30" rx="3" fill="currentColor" fill-opacity="0.06"/>
      <text x="156" y="132" text-anchor="middle" stroke="none">286 test / 58 live (abs peak)</text>
      <rect x="346" y="28" width="312" height="128" rx="4" fill="none"/>
      <text x="360" y="54" text-anchor="start" stroke="none">scores 6 channels over 96 min</text>
      <text x="360" y="76" text-anchor="start" class="dim" stroke="none">each sensor still below T_s</text>
      <text x="360" y="96" text-anchor="start" class="dim" stroke="none">joint pattern breaks manifold</text>
      <rect x="360" y="112" width="284" height="30" rx="3" fill="currentColor" fill-opacity="0.06"/>
      <text x="502" y="132" text-anchor="middle" stroke="none">28 test / 26 live (pattern shift)</text>
      <text x="330" y="182" text-anchor="middle" class="dim" stroke="none">overlap = 0 in both windows: complementary signals, not interchangeable</text>
    </svg>
  </div>
  <figcaption>Both columns evaluate the same 28,722 test windows and 7,974 live timestamps. The shaded bars mark what each definition catches that the other misses.</figcaption>
</figure>

The zero overlap came from two incompatible definitions of abnormal. The plant rule catches **absolute peaks** in a single velocity channel, even when cross-sensor dynamics look normal. TimesNet catches **joint temporal shape shifts** while every sensor stays under its static red line. Without confirmed fault logs, zero overlap does not prove my model beat the plant rule. It shows they catch disjoint blind spots.

## Ablation and blind spots

Too many anomaly-detection write-ups hide weak spots behind point-adjusted F1 scores or synthetic labels tuned to match the model. I ran two harsher stress tests instead. First, a four-variant ablation against a two-layer statistical proxy label (1,323 windows, 4.61% prevalence, of which 95.5% were single-point outliers). Second, a controlled fault-injection sweep on 200 normal windows.

| Variant | Configuration | Test rate & proxy F1 |
| :-- | :-- | :-- |
| `V1` | Single TimesNet + global P99 | 0.59% (170) · F1 1.74% |
| `V2` | Single TimesNet + state-cond. P99 | 0.27% (77) · F1 0.43% |
| `V3` | `V2` + `N_min = 5` filter | 0.10% (28) · F1 0.15% |
| `V4` | Dual-Mode + state-cond. + filter | 0.10% (28) · F1 0.15% |

Two hard facts sit right in that table. First, `V4` scores just 0.15% F1 (AUROC 0.5407) against the proxy labels. That gap reflects strictness, not collapse: the proxy flags isolated points across 4.61% of the month, while `V4` suppresses everything except sustained 5-minute episodes (0.10% rate, Reconstruction Error Ratio 3.50, Cluster Ratio 0.8889).

Second, **`V3` and `V4` returned the exact same 28 alarms on this test slice**. November only contained 367 `HIGH_LOAD` windows and zero sustained high-load anomalies, so thresholding and temporal filtering drove the final count. The 11.12x error gap and `p = 1.01 × 10⁻²²⁹` justify separate regime baselines, yet the dual-model margin stays invisible on proxy metrics until longer runs accumulate sustained `HIGH_LOAD` events.

Controlled fault injection revealed two sharper limits.

<figure>
  <img src="/images/blog/pump-anomaly/fault-injection-heatmap.png" alt="Heatmap of synthetic fault-injection detection rates across five fault types and three severities" width="1716" height="847" loading="lazy" />
  <figcaption>Model A sensitivity across 200 perturbed NORMAL_LOAD windows. Strong abrupt shifts trigger reliably at 10 sigma, gradual drift lags, and frozen flat-lines vanish completely.</figcaption>
</figure>

Look at the bottom two rows:

- **Gradual drift (66.0% at 10σ, 0.0% at 2σ and 5σ):** reconstruction models catch abrupt breaks well (100% level shift, 93% spike, 85.5% variance at 10σ). They stay conservative on slow wear until the shift grows large. Early bearing drift needs longer-horizon trend indicators alongside reconstruction.
- **Frozen sensor (0.0% at 5σ and 10σ):** ==a flat-lined sensor produced lower reconstruction MSE (0.00216) than healthy fluctuating data (0.00236)=={{In hindsight it makes perfect sense: a constant flat line is trivial for a convolutional autoencoder to rebuild. Left unguarded, a dead PLC channel looks healthier than a running pump.}}. That single row in `injection_validation.json` is why production needed a rule-based frozen-row guard ahead of the neural model.

## Shipping out of the notebook

A Colab notebook never helps a plant technician. The site already ran MySQL, a Node.js Express backend, an Angular 18 dashboard, and a Telegram bot. I slotted the anomaly pipeline into that stack as a modular layer.

Every 60 seconds, `node-cron` triggers a cycle protected by two locks. An in-memory `isRunningAD` mutex blocks overlapping ticks, and an `epochtime_end` idempotency check skips already-processed rows. On fresh data, Node spawns a stateless Python process (`torch.set_num_threads(1)` so CPU inference never thrashes the host), sends the latest 96 rows as JSON over `stdin`, and reads one JSON verdict from `stdout`.

<figure class="figure-block">
  <div class="figure-scroll">
    <svg class="figure" viewBox="0 0 660 250" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1" role="img" aria-label="The 60-second production inference loop from MySQL through Node.js and stateless Python to Angular and Telegram">
      <line x1="126" y1="8" x2="126" y2="238" stroke-dasharray="1 3"/>
      <text x="2" y="24" text-anchor="start" stroke="none">Node cron</text>
      <text x="140" y="24" text-anchor="start" stroke="none">60s tick -&gt; mutex + epochtime idempotency</text>
      <text x="2" y="58" text-anchor="start" stroke="none">MySQL DB</text>
      <text x="140" y="58" text-anchor="start" stroke="none">fetch latest 96 rows (6 raw Modbus cols)</text>
      <rect x="136" y="76" width="516" height="58" rx="4" fill="currentColor" fill-opacity="0.06"/>
      <text x="2" y="102" text-anchor="start" stroke="none">Python IPC</text>
      <text x="146" y="98" text-anchor="start" stroke="none">spawn(stdin JSON) -&gt; frozen mask -&gt; RobustScaler</text>
      <text x="146" y="118" text-anchor="start" class="dim" stroke="none">GMM router + Ampere mask -&gt; Model A/B -&gt; stdout JSON</text>
      <text x="2" y="162" text-anchor="start" stroke="none">Action map</text>
      <text x="140" y="162" text-anchor="start" stroke="none">dominant sensor -&gt; inspection cue -&gt; log to MySQL</text>
      <text x="2" y="196" text-anchor="start" stroke="none">Filter</text>
      <text x="140" y="196" text-anchor="start" stroke="none">N_min = 5 consecutive + cooldown / 2.0x escalation</text>
      <text x="2" y="230" text-anchor="start" stroke="none">Operators</text>
      <text x="140" y="230" text-anchor="start" stroke="none">Angular 18 dashboard + structured Telegram alert</text>
    </svg>
  </div>
  <figcaption>The shaded block is stateless: every tick reloads saved artifacts from disk, so retrained weights or thresholds take effect without restarting Node.</figcaption>
</figure>

Inside that Python script sit two unglamorous guards that matter more in production than another encoder block:

1. **Frozen PLC holdover masking:** when more than 5 consecutive rows carry identical values across all six channels, rows past the fifth are stripped before scaling.
2. **State-consistent Ampere filtering:** live buffers can mix a short high-load burst with normal rows. The script filters out-of-regime rows against the GMM midpoints and baseline P01/P99 bounds. If fewer than `seq_len` clean rows remain, it safely downgrades the tick to `TRANSITION`.

<details>
  <summary>Core runtime guardrails in the stateless Python inference script</summary>

```python
frozen_mask = np.ones(len(raw), dtype=bool)
run_start = -1
for i in range(1, len(raw)):
    if np.array_equal(raw[i], raw[i - 1]):
        if run_start == -1:
            run_start = i - 1
        if i - run_start + 1 > 5:
            frozen_mask[run_start + 5 : i + 1] = False
    else:
        run_start = -1
raw = raw[frozen_mask]

sorted_means = sorted(gmm.means_.flatten().tolist())
transition_bound = (sorted_means[0] + sorted_means[1]) / 2.0
normal_high_bound = (sorted_means[1] + sorted_means[2]) / 2.0

if state == "NORMAL_LOAD":
    upper = min(baseline["NORMAL_LOAD"]["Ampere"]["p99"],
                normal_high_bound)
    mask = (raw[:, 0] > transition_bound) & (raw[:, 0] < upper)
else:
    lower = max(baseline["HIGH_LOAD"]["Ampere"]["p01"],
                normal_high_bound)
    mask = raw[:, 0] >= lower

if len(raw[mask]) < seq_len:
    return {
        "state": "TRANSITION",
        "score": 0.0,
        "is_anomaly": False,
    }
```

</details>

Exact Shapley attribution over 96x6 sequences is intractable in a 60-second CPU loop. Instead, I decomposed scaled MSE per sensor (`epsilon_i`) and flagged the largest contributor as the **dominant sensor**. Across all 28 confirmed test windows, **85.7% pointed to the radial Z-axis** (`HWP_ZAV` 50.0%, `HWP_ZHFA` 35.7%). `HWP_TEMP` and `HWP_XAV` took 7.1% each, with zero fallbacks. Each pattern maps to an Indonesian-language inspection rule (bearing clearance for HFA, alignment/foundation for velocity, cooling for temperature). Telegram dispatch adds a cooldown timer that only bypasses when a new score jumps past 2.0x the last alerted score.

All seven black-box functional scenarios passed: IDLE bypass, quiet normal and high-load runs, 5-cycle persistence, 3-cycle suppression, short buffers, and duplicate timestamps. On June 5, 2026, ==five plant operators ran 11 UAT scenarios and scored the system at an average SUS of 82.0=={{Five respondents is fine for formative usability testing, not for claiming statistical superiority over industry norms. Two tasks needed brief guidance on operating-state labels and sensor rules, showing exactly where dashboard copy needed tightening.}}. They completed 53 of 55 tasks independently, 2 with guidance, zero failures, and 5 of 5 accepted the tool.

## What the defense cut

The sharpest lesson of the whole project did not come from PyTorch. It came from my thesis defense.

I originally titled the thesis as a **Predictive Maintenance System**, and I pushed back hard when the examiners challenged it. They asked me to sketch axial versus radial vibration on the spot and pressed a blunt question: *if your model only detects anomalies, why are you calling it predictive?* Even when I could defend the sensor physics, their core critique stood. My deployed models ran with `pred_len = 0`. They neither forecasted future vibration nor estimated remaining useful life. Worse, RMS velocity in the 10 Hz to 1 kHz band cannot physically separate shaft misalignment from looseness on its own (Brito et al., 2021).

Revising for re-defense forced me to cut every over-claimed phrase ("predictive maintenance", "root-cause diagnosis", "downtime reduction") and lock a strict two-layer definition. An anomaly is a sustained multivariate reconstruction deviation (`MSE > state P99` for at least 5 cycles) paired with an inspection cue. It is never a confirmed mechanical verdict. Cutting the inflated words made the engineering stronger, not smaller.

If I could change one thing at the plant tomorrow before touching another neural layer, I would **log the existing PLC CIP/SIP button directly into MySQL**. Inferring state from motor current via GMM worked well under label scarcity, yet visual dashboard checks still caught occasional short high-load bursts mixing inside normal windows. One boolean PLC flag would kill mixed-window routing noise, simplify inference, and let maintenance logs validate those 28 model-only events once and for all.

## References

### Time-series models

- **Wu, H., Hu, T., Liu, Y., Zhou, H., Wang, J., and Long, M.** [*TimesNet: Temporal 2D-Variation Modeling for General Time Series Analysis*](https://openreview.net/forum?id=ju_Uqw384Oq) (ICLR 2023) and [THUML Time-Series-Library](https://github.com/thuml/Time-Series-Library). Source of the FFT period-discovery and 2D Inception reconstruction architecture used in both experts.
- **Wang, Y., Wu, H., Dong, J., Liu, Y., Wang, C., Long, M., and Wang, J.** [*Deep Time Series Models: A Comprehensive Survey and Benchmark*](https://arxiv.org/abs/2407.13278) (2024). Reports TSLib's 30-model library, 13 benchmarked deep backbones, and TimesNet's 85.24% F1 anomaly-detection score.
- **Zamanzadeh Darban, Z., and Webb, G. I.** [*Deep Learning for Time Series Anomaly Detection: A Survey*](https://arxiv.org/abs/2211.05244) (2024). Taxonomy of forecasting vs. reconstruction paradigms and why reconstruction detectors lag on gradual drift.
- **Liu, Y., Wu, H., Wang, J., and Long, M.** [*Non-stationary Transformers: Exploring the Stationarity in Time Series Forecasting*](https://arxiv.org/abs/2205.14415) (NeurIPS 2022). Basis for avoiding aggressive detrending that removes anomaly variation.
- **Xu, H., Chen, W., Zhao, N., et al.** [*Unsupervised Anomaly Detection via Variational Auto-Encoder for Seasonal KPIs in Web Applications*](https://arxiv.org/abs/1802.03903) (WWW 2018). Precedent for event-level aggregation over single-point anomaly flags.
- **Shazeer, N., Mirhoseini, A., Maziarz, K., et al.** [*Outrageously Large Neural Networks: The Sparsely-Gated Mixture-of-Experts Layer*](https://arxiv.org/abs/1701.06538) (2017). Conceptual framing for routing inputs to specialized experts.

### Industrial monitoring

- **Brito, L. C., Susto, G. A., Brito, J. N., and Duarte, M. A. V.** [*An Explainable Artificial Intelligence Approach for Unsupervised Fault Detection and Diagnosis in Rotating Machinery*](https://arxiv.org/abs/2102.11848) (2021). Explains why RMS velocity cannot disambiguate misalignment from looseness alone and motivates feature-importance triage.
- **Chen, L., Wei, L., Wang, Y., Wang, J., and Li, W.** *Monitoring and Predictive Maintenance of Centrifugal Pumps Based on Smart Sensors* (*Sensors* 22(6), 2022; DOI: 10.3390/s22062106). Failure-mode vibration signatures for centrifugal pumps.
- **ISO 13373-1:2002.** *Condition monitoring and diagnostics of machines: Vibration condition monitoring, Part 1: General procedures*. Establishes operating-state-conditioned trending on bearing housings.
- **Turck Banner.** *QM30VT2 Vibration and Temperature Sensor Datasheet*. Hardware specification for the dual-axis X/Z transducer (10 Hz to 1 kHz RMS velocity, 1 to 4 kHz HFA, RS-485 Modbus).

### Statistics and code

- **Sri Kresna Maha Dewa.** [*GMM-Routed TimesNet Mixture of Experts for Pump Anomaly Detection*](https://github.com/srikresna/gmm-routed-timesnet-moe-for-pump-anomaly-detection). Public repository with the compact PyTorch TimesNet code, architecture notes, and runnable synthetic demo.
- **Lundberg, S., and Lee, S.-I.** [*A Unified Approach to Interpreting Model Predictions*](https://arxiv.org/abs/1705.07874) (2017). Axiomatic foundation for feature attribution, approximated here via per-channel MSE decomposition.
- **scikit-learn.** [*`RobustScaler` API Documentation*](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.RobustScaler.html), and **Huber, P. J.** *Robust Statistics* (Wiley, 1981). Median (50%) and IQR (25%) breakdown-point properties under contaminated industrial streams.
- **Brooke, J.** *SUS: A Quick and Dirty Usability Scale* (*Usability Evaluation in Industry*, 1995). Standard scoring protocol for the operator UAT (82.0 average across 5 respondents).

[^1]: The existing plant threshold is `T_s = 1.30 * (mean + std)`, computed independently per sensor over the six-month baseline period (213,236 rows prior to the November test window). On the held-out test set, only `HWP_XAV` (3.430 mm/s, 344 crossings) and `HWP_ZAV` (2.044 mm/s, 234 crossings) ever exceeded their static limits.
[^2]: In robust statistics (Huber, 1981), the sample median has a 50% breakdown point and the interquartile range has a 25% breakdown point, compared to 0% for the sample mean and standard deviation. Fitting `RobustScaler` strictly on the June to September training split (133,403 steady-state rows) also prevents validation and test leakage.
[^3]: Two-sided Mann-Whitney U test comparing test-set reconstruction error distributions between `NORMAL_LOAD` (n = 28,355, mean 0.003086, P99 0.058402) and `HIGH_LOAD` (n = 367, mean 0.118730, P99 0.764131): `U = 96,002`, `p = 1.01 × 10⁻²²⁹`.
