import type { ReactionMeta } from "../../utils/reactions";

interface Particle {
    el: HTMLElement;
    x: number;
    y: number;
    vx: number;
    vy: number;
    gravity: number;
    drag: number;
    angle: number;
    spin: number;
    age: number;
    maxAge: number;
    baseScale: number;
}

const particles: Particle[] = [];
let particleLayer: HTMLElement | null = null;
let rafId: number | null = null;
let lastFrameAt = 0;

function prefersReducedMotion(): boolean {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getParticleLayer(): HTMLElement {
    if (particleLayer && document.body.contains(particleLayer)) {
        return particleLayer;
    }
    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.style.position = "fixed";
    layer.style.inset = "0";
    layer.style.pointerEvents = "none";
    layer.style.overflow = "hidden";
    layer.style.zIndex = "70";
    document.body.appendChild(layer);
    particleLayer = layer;
    return layer;
}

function createReactionNode(meta: ReactionMeta, size: number): HTMLElement {
    const el = document.createElement("span");
    el.style.position = "fixed";
    el.style.left = "0";
    el.style.top = "0";
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.color = meta.color;
    el.style.willChange = "transform, opacity";
    el.style.filter = "drop-shadow(0 2px 4px rgba(18, 22, 27, 0.14))";
    el.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none">${meta.svgInner}</svg>`;
    return el;
}

function createSparkNode(color: string, width: number, height: number): HTMLElement {
    const el = document.createElement("span");
    el.style.position = "fixed";
    el.style.left = "0";
    el.style.top = "0";
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.borderRadius = "9999px";
    el.style.backgroundColor = color;
    el.style.willChange = "transform, opacity";
    return el;
}

function tickParticles(now: number): void {
    const dt = lastFrameAt ? Math.min(2.2, (now - lastFrameAt) / 16.667) : 1;
    lastFrameAt = now;

    for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.age += dt * 16.667;
        if (p.age >= p.maxAge) {
            p.el.remove();
            particles.splice(i, 1);
            continue;
        }

        p.vx *= Math.pow(p.drag, dt);
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;

        const progress = p.age / p.maxAge;
        const popIn = Math.min(1, progress * 6.5);
        const fadeOut = progress > 0.62 ? 1 - (progress - 0.62) / 0.38 : 1;
        const scale = p.baseScale * (0.45 + 0.55 * popIn) * (0.72 + 0.28 * fadeOut);

        p.el.style.opacity = String(Math.max(0, Math.min(1, fadeOut)));
        p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${p.angle.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
    }

    if (particles.length > 0) {
        rafId = requestAnimationFrame(tickParticles);
    } else {
        rafId = null;
        lastFrameAt = 0;
    }
}

function ensureParticleLoop(): void {
    if (rafId !== null) return;
    lastFrameAt = performance.now();
    rafId = requestAnimationFrame(tickParticles);
}

export function spawnCoolParticles(
    originEl: HTMLElement,
    meta: ReactionMeta,
    mode: "tap" | "burst" | "maxed",
    step: number,
): void {
    if (prefersReducedMotion()) return;

    const layer = getParticleLayer();
    const rect = originEl.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const oy = rect.top + rect.height / 2;

    if (mode === "maxed") {
        for (let i = 0; i < 2; i += 1) {
            const el = createReactionNode(meta, 12 + Math.random() * 4);
            layer.appendChild(el);
            particles.push({
                el,
                x: ox + (Math.random() - 0.5) * 10,
                y: oy - 4,
                vx: (Math.random() - 0.5) * 3.4,
                vy: -(3.8 + Math.random() * 2.2),
                gravity: 0.26,
                drag: 0.985,
                angle: (Math.random() - 0.5) * 24,
                spin: (Math.random() - 0.5) * 6,
                age: 0,
                maxAge: 520 + Math.random() * 140,
                baseScale: 0.9,
            });
        }
        ensureParticleLoop();
        return;
    }

    if (mode === "burst") {
        const iconCount = 18;
        for (let i = 0; i < iconCount; i += 1) {
            const el = createReactionNode(meta, 14 + Math.random() * 10);
            layer.appendChild(el);
            const spreadAngle =
                -Math.PI / 2 +
                (i / (iconCount - 1) - 0.5) * 2.15 +
                (Math.random() - 0.5) * 0.28;
            const speed = 5.6 + Math.random() * 6.4;
            particles.push({
                el,
                x: ox + (Math.random() - 0.5) * 12,
                y: oy + (Math.random() - 0.5) * 6,
                vx: Math.cos(spreadAngle) * speed,
                vy: Math.sin(spreadAngle) * speed - 1.4,
                gravity: 0.28 + Math.random() * 0.08,
                drag: 0.986,
                angle: (Math.random() - 0.5) * 36,
                spin: (Math.random() - 0.5) * 11,
                age: 0,
                maxAge: 860 + Math.random() * 420,
                baseScale: 0.95 + Math.random() * 0.25,
            });
        }

        const sparkColors = [meta.color, "#12161b", "#c7923e"];
        for (let i = 0; i < 12; i += 1) {
            const el = createSparkNode(
                sparkColors[i % sparkColors.length],
                6 + Math.random() * 6,
                2.5 + Math.random() * 1.5,
            );
            layer.appendChild(el);
            const radial = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.3;
            const speed = 4.2 + Math.random() * 5.2;
            particles.push({
                el,
                x: ox,
                y: oy,
                vx: Math.cos(radial) * speed,
                vy: Math.sin(radial) * speed - 2.4,
                gravity: 0.24,
                drag: 0.975,
                angle: (radial * 180) / Math.PI,
                spin: (Math.random() - 0.5) * 14,
                age: 0,
                maxAge: 620 + Math.random() * 260,
                baseScale: 1,
            });
        }

        ensureParticleLoop();
        return;
    }

    const tapCount = Math.min(6, 2 + step);
    for (let i = 0; i < tapCount; i += 1) {
        const el = createReactionNode(meta, 14 + Math.random() * 6);
        layer.appendChild(el);
        const speedHorz = 2.6 + step * 0.55;
        const speedUp = 5.2 + step * 0.65;
        particles.push({
            el,
            x: ox + (Math.random() - 0.5) * 10,
            y: oy - 4,
            vx: (Math.random() - 0.5) * 2 * speedHorz,
            vy: -(speedUp * (0.72 + Math.random() * 0.45)),
            gravity: 0.3,
            drag: 0.986,
            angle: (Math.random() - 0.5) * 28,
            spin: (Math.random() - 0.5) * 8,
            age: 0,
            maxAge: 680 + Math.random() * 240,
            baseScale: 0.9 + Math.random() * 0.15,
        });
    }
    ensureParticleLoop();
}
