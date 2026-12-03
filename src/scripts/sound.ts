export type SoundId =
    | "click"
    | "tick"
    | "hover"
    | "sparkle"
    | "cta"
    | "swipe"
    | "bookOpen"
    | "bookClose"
    | "write";

interface SoundSpec {
    src?: string;
    synth?: "sparkle" | "cta";
    volume: number;
    cooldownMs: number;
    pitchJitter: number;
    defaultRate?: number;
    trimThreshold?: number;
}

export interface PlaySoundOptions {
    volume?: number;
    playbackRate?: number;
    durationMs?: number;
    randomOffset?: boolean;
}

const STORAGE_KEY = "srikresna-sound";

const SOUNDS: Record<SoundId, SoundSpec> = {
    click: {
        src: "/sounds/ui-click.mp3",
        volume: 0.28,
        cooldownMs: 45,
        pitchJitter: 0.04,
        trimThreshold: 0.015,
    },
    tick: {
        src: "/sounds/ui-tick.mp3",
        volume: 0.22,
        cooldownMs: 45,
        pitchJitter: 0.04,
        trimThreshold: 0.012,
    },
    hover: {
        src: "/sounds/ui-tick.mp3",
        volume: 0.085,
        cooldownMs: 40,
        pitchJitter: 0.05,
        defaultRate: 1.28,
        trimThreshold: 0.012,
    },
    sparkle: {
        synth: "sparkle",
        volume: 0.065,
        cooldownMs: 180,
        pitchJitter: 0.03,
    },
    cta: {
        synth: "cta",
        volume: 0.075,
        cooldownMs: 140,
        pitchJitter: 0.03,
    },
    swipe: {
        src: "/sounds/pen-write.mp3",
        volume: 0.22,
        cooldownMs: 180,
        pitchJitter: 0.05,
        defaultRate: 1.55,
        trimThreshold: 0.008,
    },
    bookOpen: {
        src: "/sounds/book-open.mp3",
        volume: 0.34,
        cooldownMs: 160,
        pitchJitter: 0.05,
        trimThreshold: 0.012,
    },
    bookClose: {
        src: "/sounds/book-close.mp3",
        volume: 0.32,
        cooldownMs: 160,
        pitchJitter: 0.04,
        trimThreshold: 0.012,
    },
    write: {
        src: "/sounds/pen-write.mp3",
        volume: 0.3,
        cooldownMs: 220,
        pitchJitter: 0.04,
        trimThreshold: 0.008,
    },
};

let audioCtx: AudioContext | null = null;
const bufferBySrc = new Map<string, AudioBuffer>();
const inflightBySrc = new Map<string, Promise<AudioBuffer | null>>();
const lastPlayedAt = new Map<SoundId, number>();
let activeWrite: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let listenersBound = false;

export function isSoundEnabled(): boolean {
    try {
        return localStorage.getItem(STORAGE_KEY) !== "off";
    } catch {
        return true;
    }
}

function syncToggleButtons(): void {
    const enabled = isSoundEnabled();
    document
        .querySelectorAll<HTMLButtonElement>("[data-sound-toggle]")
        .forEach((btn) => {
            btn.setAttribute("aria-pressed", String(enabled));
            btn.dataset.soundState = enabled ? "on" : "off";
            btn.title = enabled ? "Sound effects: on" : "Sound effects: off";
        });
}

function getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!audioCtx) {
        const Ctor =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;
        if (!Ctor) return null;
        audioCtx = new Ctor();
    }
    return audioCtx;
}

function unlockContext(): void {
    if (!isSoundEnabled()) return;
    const ctx = getContext();
    if (ctx && ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
    }
}

function trimLeadingSilence(
    ctx: AudioContext,
    buffer: AudioBuffer,
    threshold: number,
): AudioBuffer {
    const channels = buffer.numberOfChannels;
    let firstSample = buffer.length;
    for (let c = 0; c < channels; c += 1) {
        const data = buffer.getChannelData(c);
        for (let i = 0; i < data.length; i += 1) {
            if (Math.abs(data[i]) >= threshold) {
                if (i < firstSample) firstSample = i;
                break;
            }
        }
    }
    const leadIn = Math.max(0, firstSample - Math.floor(buffer.sampleRate * 0.003));
    if (leadIn <= 0 || leadIn >= buffer.length) return buffer;
    const length = buffer.length - leadIn;
    const trimmed = ctx.createBuffer(channels, length, buffer.sampleRate);
    for (let c = 0; c < channels; c += 1) {
        trimmed.getChannelData(c).set(buffer.getChannelData(c).subarray(leadIn));
    }
    return trimmed;
}

async function loadBuffer(id: SoundId): Promise<AudioBuffer | null> {
    const spec = SOUNDS[id];
    if (!spec.src) return null;
    const cached = bufferBySrc.get(spec.src);
    if (cached) return cached;

    const existing = inflightBySrc.get(spec.src);
    if (existing) return existing;

    const ctx = getContext();
    if (!ctx) return null;

    const src = spec.src;
    const promise = fetch(src)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
            if (decoded) {
                const trimmed = trimLeadingSilence(
                    ctx,
                    decoded,
                    spec.trimThreshold ?? 0.012,
                );
                bufferBySrc.set(src, trimmed);
                inflightBySrc.delete(src);
                return trimmed;
            }
            inflightBySrc.delete(src);
            return null;
        })
        .catch(() => {
            inflightBySrc.delete(src);
            return null;
        });

    inflightBySrc.set(src, promise);
    return promise;
}

export function stopWritingSound(): void {
    if (!activeWrite || !audioCtx) return;
    const { source, gain } = activeWrite;
    activeWrite = null;
    const now = audioCtx.currentTime;
    try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
        source.stop(now + 0.09);
    } catch {
        return;
    }
}

export function setSoundEnabled(enabled: boolean): void {
    try {
        localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    } catch {
        return;
    }
    if (!enabled) {
        stopWritingSound();
    } else {
        unlockContext();
        warmCoreSounds();
    }
    syncToggleButtons();
}

export function preloadSound(id: SoundId): void {
    if (!isSoundEnabled()) return;
    void loadBuffer(id);
}

function warmCoreSounds(): void {
    if (!isSoundEnabled()) return;
    void loadBuffer("click");
    void loadBuffer("tick");
    if (document.querySelector(".shelf-book, .folder-link")) {
        void loadBuffer("bookOpen");
    }
    if (document.querySelector(".shelf-book")) {
        void loadBuffer("bookClose");
    }
    if (document.querySelector("[data-hover-sound='swipe'], .annotation-note")) {
        void loadBuffer("swipe");
    }
}

function playSynth(
    ctx: AudioContext,
    kind: "sparkle" | "cta",
    volume: number,
    jitter: number,
): boolean {
    const now = ctx.currentTime;
    const pitch = 1 + (Math.random() * 2 - 1) * jitter;

    if (kind === "sparkle") {
        const notes = [
            { freq: 1174.66 * pitch, offset: 0, dur: 0.22, amp: volume },
            { freq: 1567.98 * pitch, offset: 0.045, dur: 0.24, amp: volume * 0.8 },
            { freq: 2093.0 * pitch, offset: 0.09, dur: 0.26, amp: volume * 0.55 },
        ];
        for (const n of notes) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(n.freq, now + n.offset);
            gain.gain.setValueAtTime(0.0001, now + n.offset);
            gain.gain.linearRampToValueAtTime(n.amp, now + n.offset + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + n.offset + n.dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + n.offset);
            osc.stop(now + n.offset + n.dur + 0.01);
        }
        return true;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, now);
    filter.connect(ctx.destination);

    const tones = [
        { freq: 523.25 * pitch, offset: 0, dur: 0.11, amp: volume },
        { freq: 659.25 * pitch, offset: 0.04, dur: 0.14, amp: volume * 0.85 },
    ];
    for (const t of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(t.freq, now + t.offset);
        gain.gain.setValueAtTime(0.0001, now + t.offset);
        gain.gain.linearRampToValueAtTime(t.amp, now + t.offset + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + t.offset + t.dur);
        osc.connect(gain);
        gain.connect(filter);
        osc.start(now + t.offset);
        osc.stop(now + t.offset + t.dur + 0.01);
    }
    return true;
}

function scheduleBuffer(
    ctx: AudioContext,
    id: SoundId,
    buffer: AudioBuffer,
    options: PlaySoundOptions,
): boolean {
    const spec = SOUNDS[id];
    lastPlayedAt.set(id, performance.now());

    if (id === "write") {
        stopWritingSound();
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const jitter = (Math.random() * 2 - 1) * spec.pitchJitter;
    source.playbackRate.value = Math.max(
        0.5,
        (options.playbackRate ?? spec.defaultRate ?? 1) + jitter,
    );

    const gain = ctx.createGain();
    const volume = options.volume ?? spec.volume;
    const now = ctx.currentTime;

    source.connect(gain);
    gain.connect(ctx.destination);

    if (id === "swipe") {
        const dur = Math.min(buffer.duration, 0.22);
        const offset = Math.random() * Math.min(0.2, Math.max(0, buffer.duration - dur));
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.025);
        gain.gain.setValueAtTime(volume, now + dur - 0.07);
        gain.gain.linearRampToValueAtTime(0.0001, now + dur);
        source.start(now, offset, dur + 0.01);
        return true;
    }

    if (id === "write") {
        const targetSec = Math.min(
            buffer.duration,
            Math.max(0.45, (options.durationMs ?? 1100) / 1000),
        );
        const maxOffset = Math.max(0, buffer.duration - targetSec - 0.05);
        const offset =
            options.randomOffset !== false && maxOffset > 0
                ? Math.random() * Math.min(0.25, maxOffset)
                : 0;
        const fadeOut = Math.min(0.18, targetSec * 0.25);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.04);
        gain.gain.setValueAtTime(volume, now + Math.max(0.05, targetSec - fadeOut));
        gain.gain.linearRampToValueAtTime(0.0001, now + targetSec);

        activeWrite = { source, gain };
        source.onended = () => {
            if (activeWrite?.source === source) activeWrite = null;
        };
        source.start(now, offset, targetSec + 0.02);
        return true;
    }

    gain.gain.setValueAtTime(volume, now);
    source.start(now);
    return true;
}

export async function playSound(
    id: SoundId,
    options: PlaySoundOptions = {},
): Promise<boolean> {
    if (!isSoundEnabled()) return false;

    const spec = SOUNDS[id];
    const nowMs = performance.now();
    const prev = lastPlayedAt.get(id) ?? 0;
    if (nowMs - prev < spec.cooldownMs) return false;

    const ctx = getContext();
    if (!ctx) return false;

    if (spec.synth) {
        if (ctx.state === "suspended") {
            try {
                await ctx.resume();
            } catch {
                return false;
            }
        }
        if (ctx.state !== "running") return false;
        lastPlayedAt.set(id, performance.now());
        return playSynth(ctx, spec.synth, options.volume ?? spec.volume, spec.pitchJitter);
    }

    const cached = spec.src ? bufferBySrc.get(spec.src) : undefined;
    if (cached && ctx.state === "running") {
        return scheduleBuffer(ctx, id, cached, options);
    }

    if (ctx.state === "suspended") {
        try {
            await ctx.resume();
        } catch {
            return false;
        }
    }
    if (ctx.state !== "running") return false;

    const buffer = cached ?? (await loadBuffer(id));
    if (!buffer || !isSoundEnabled()) return false;

    return scheduleBuffer(ctx, id, buffer, options);
}

export async function playReactionSound(
    step: number,
    burst = false,
): Promise<boolean> {
    if (!isSoundEnabled()) return false;
    const ctx = getContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
        try {
            await ctx.resume();
        } catch {
            return false;
        }
    }
    if (ctx.state !== "running") return false;

    const now = ctx.currentTime;
    const jitter = 1 + (Math.random() * 2 - 1) * 0.025;

    if (burst) {
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(4200, now);
        filter.connect(ctx.destination);

        const burstNotes = [
            { freq: 523.25 * jitter, offset: 0, dur: 0.16, amp: 0.095, type: "triangle" as const },
            { freq: 659.25 * jitter, offset: 0.028, dur: 0.18, amp: 0.09, type: "triangle" as const },
            { freq: 783.99 * jitter, offset: 0.056, dur: 0.2, amp: 0.085, type: "sine" as const },
            { freq: 1046.5 * jitter, offset: 0.084, dur: 0.26, amp: 0.08, type: "sine" as const },
            { freq: 1318.51 * jitter, offset: 0.115, dur: 0.3, amp: 0.06, type: "sine" as const },
        ];
        for (const n of burstNotes) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = n.type;
            osc.frequency.setValueAtTime(n.freq * 0.94, now + n.offset);
            osc.frequency.exponentialRampToValueAtTime(n.freq, now + n.offset + 0.024);
            gain.gain.setValueAtTime(0.0001, now + n.offset);
            gain.gain.linearRampToValueAtTime(n.amp, now + n.offset + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + n.offset + n.dur);
            osc.connect(gain);
            gain.connect(filter);
            osc.start(now + n.offset);
            osc.stop(now + n.offset + n.dur + 0.01);
        }
        return true;
    }

    const scale = [523.25, 587.33, 659.25, 783.99, 880.0];
    const idx = Math.max(0, Math.min(scale.length - 1, step - 1));
    const baseFreq = scale[idx] * jitter;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseFreq * 0.78, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.06, now + 0.032);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.09);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
    return true;
}

const HOVER_LIST_SELECTOR =
    ".fade-list > li > a, a.ink-row, [data-music-recent] a, [data-music-albums] a, [data-music-artists] a, [data-rail-link], .nav-item a, .site-footer a, .listening-link";

const PRESS_SOUND_SELECTOR =
    ".nav-item a, .fade-list > li > a, a.ink-row, a.marker, a.folder-link, .period-btn, [data-music-recent] a, [data-music-albums] a, [data-music-artists] a, [data-rail-link], .site-footer a, .listening-link, [data-hover-sound], button:not([data-sound-toggle]), details:not(.shelf-book details) > summary, [data-sound]";

function bindGlobalInteractions(): void {
    if (listenersBound) return;
    listenersBound = true;

    let warmed = false;
    const warmOnce = () => {
        if (warmed) return;
        warmed = true;
        warmCoreSounds();
    };

    window.addEventListener("pointermove", warmOnce, { once: true, passive: true });
    window.addEventListener(
        "keydown",
        () => {
            unlockContext();
            warmOnce();
        },
        { passive: true },
    );

    window.addEventListener(
        "pointerdown",
        (event) => {
            unlockContext();
            warmOnce();
            if (!isSoundEnabled()) return;
            if (event.button !== 0 && event.pointerType === "mouse") return;

            const target = event.target;
            if (!(target instanceof Element)) return;
            if (target.closest("[data-sound-toggle]")) return;
            if (target.closest("[data-reaction-btn]")) return;
            if (target.closest(".shelf-book summary")) return;

            if (target.closest(".rss-copy-btn")) {
                void playSound("tick", { playbackRate: 1.12 });
                return;
            }

            if (target.closest("[data-rail-link]")) {
                void playSound("tick", { volume: 0.18 });
                return;
            }

            const pressTarget = target.closest<HTMLElement>(PRESS_SOUND_SELECTOR);
            if (!pressTarget) return;

            const custom = pressTarget.dataset.sound as SoundId | undefined;
            if (custom && custom in SOUNDS) {
                void playSound(custom);
                return;
            }

            void playSound("click");
        },
        { passive: true },
    );

    document.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;

        const toggleBtn = target.closest<HTMLButtonElement>("[data-sound-toggle]");
        if (toggleBtn) {
            const next = !isSoundEnabled();
            setSoundEnabled(next);
            if (next) {
                void playSound("tick", { playbackRate: 1.08 });
            }
            return;
        }

        if (!isSoundEnabled()) return;

        const bookSummary = target.closest<HTMLElement>(".shelf-book summary");
        if (bookSummary) {
            const details = bookSummary.parentElement;
            const isCurrentlyOpen =
                details instanceof HTMLDetailsElement && details.open;
            void playSound(isCurrentlyOpen ? "bookClose" : "bookOpen");
            return;
        }

        if (event.detail === 0) {
            if (target.closest(".rss-copy-btn")) {
                void playSound("tick", { playbackRate: 1.12 });
            } else if (target.closest("[data-rail-link]")) {
                void playSound("tick", { volume: 0.18 });
            } else if (target.closest(PRESS_SOUND_SELECTOR)) {
                void playSound("click");
            }
        }
    });

    let lastFolderAt = 0;
    let lastHoveredEl: Element | null = null;

    document.addEventListener(
        "pointerover",
        (event) => {
            if (!isSoundEnabled()) return;
            if (event.pointerType !== "mouse") return;
            const target = event.target;
            if (!(target instanceof Element)) return;

            const customHover = target.closest<HTMLElement>("[data-hover-sound]");
            if (customHover) {
                if (customHover === lastHoveredEl) return;
                lastHoveredEl = customHover;
                const sound = customHover.dataset.hoverSound as SoundId | undefined;
                if (sound && sound in SOUNDS) {
                    void playSound(sound);
                }
                return;
            }

            const folder = target.closest(".folder-link");
            if (folder) {
                if (folder === lastHoveredEl) return;
                lastHoveredEl = folder;
                const now = performance.now();
                if (now - lastFolderAt >= 360) {
                    lastFolderAt = now;
                    void playSound("bookOpen", { volume: 0.16, playbackRate: 1.18 });
                }
                return;
            }

            const row = target.closest(HOVER_LIST_SELECTOR);
            if (row) {
                if (row === lastHoveredEl) return;
                lastHoveredEl = row;
                void playSound("hover");
                return;
            }

            lastHoveredEl = null;
        },
        { passive: true },
    );
}

function initSound(): void {
    bindGlobalInteractions();
    syncToggleButtons();
    if (typeof requestIdleCallback === "function") {
        requestIdleCallback(() => warmCoreSounds(), { timeout: 1200 });
    } else {
        window.setTimeout(warmCoreSounds, 200);
    }
}

initSound();
document.addEventListener("astro:page-load", initSound);
