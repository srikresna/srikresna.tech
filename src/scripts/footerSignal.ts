import { playSound } from "./sound";

function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}

function segment(p: number, start: number, end: number): number {
    return clamp01((p - start) / (end - start));
}

function initFooterSignal(): void {
    const signals = Array.from(
        document.querySelectorAll<SVGSVGElement>("[data-footer-signal]"),
    );
    if (signals.length === 0) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
        for (const el of signals) {
            el.style.setProperty("--obs", "1");
            el.style.setProperty("--ucl", "1");
            el.style.setProperty("--anom", "1");
            el.style.setProperty("--fc", "1");
            el.dataset.anomalyActive = "true";
        }
        return;
    }

    for (const el of signals) {
        if (el.dataset.initialized === "true") continue;
        el.dataset.initialized = "true";

        let current = 0;
        let target = 0;
        let rafId = 0;
        let anomalyPinged = false;

        const apply = (p: number) => {
            const obs = segment(p, 0, 0.72);
            const ucl = segment(p, 0.08, 0.52);
            const anom = segment(p, 0.56, 0.76);
            const fc = segment(p, 0.68, 1);

            el.style.setProperty("--obs", obs.toFixed(4));
            el.style.setProperty("--ucl", ucl.toFixed(4));
            el.style.setProperty("--anom", anom.toFixed(4));
            el.style.setProperty("--fc", fc.toFixed(4));

            const active = anom > 0.85;
            el.dataset.anomalyActive = active ? "true" : "false";

            if (active && !anomalyPinged) {
                anomalyPinged = true;
                void playSound("tick", { volume: 0.1, playbackRate: 1.35 });
            } else if (anom < 0.2) {
                anomalyPinged = false;
            }
        };

        const computeTarget = (): number => {
            const rect = el.getBoundingClientRect();
            const vh = window.innerHeight;
            const remaining =
                document.documentElement.scrollHeight - (window.scrollY + vh);

            if (rect.top >= vh) return 0;
            if (remaining <= 16) return 1;

            const span = Math.max(140, Math.min(260, vh * 0.28));
            const entered = vh - rect.top;
            return clamp01(entered / span);
        };

        const tick = () => {
            rafId = 0;
            const diff = target - current;
            if (Math.abs(diff) < 0.002) {
                current = target;
                apply(current);
                return;
            }
            current += diff * 0.14;
            apply(current);
            rafId = requestAnimationFrame(tick);
        };

        const sync = () => {
            target = computeTarget();
            if (!rafId) {
                rafId = requestAnimationFrame(tick);
            }
        };

        apply(0);
        window.addEventListener("scroll", sync, { passive: true });
        window.addEventListener("resize", sync, { passive: true });
        sync();
    }
}

initFooterSignal();
document.addEventListener("astro:page-load", initFooterSignal);
