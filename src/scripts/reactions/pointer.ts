import type { ReactionId, ReactionMeta } from "../../utils/reactions";

interface PointerElements {
    root: HTMLElement;
    icon: HTMLElement;
    pill: HTMLElement;
}

let pointerEls: PointerElements | null = null;
let activeId: ReactionId | null = null;
let globalBound = false;

function supportsFinePointer(): boolean {
    return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

function getPointerElements(): PointerElements {
    if (pointerEls && document.body.contains(pointerEls.root)) {
        return pointerEls;
    }
    const root = document.createElement("div");
    root.className = "rx-pointer";
    root.dataset.rxPointer = "";
    root.dataset.visible = "false";
    root.setAttribute("aria-hidden", "true");

    const inner = document.createElement("div");
    inner.className = "rx-pointer-inner";

    const icon = document.createElement("span");
    icon.className = "rx-pointer-icon";

    const pill = document.createElement("span");
    pill.className = "rx-pointer-pill";

    inner.appendChild(icon);
    inner.appendChild(pill);
    root.appendChild(inner);
    document.body.appendChild(root);

    pointerEls = { root, icon, pill };
    return pointerEls;
}

export function hideReactionPointer(): void {
    if (!pointerEls) return;
    pointerEls.root.dataset.visible = "false";
    pointerEls.root.dataset.pressed = "false";
}

export function bindGlobalPointerDismiss(): void {
    if (globalBound) return;
    globalBound = true;
    window.addEventListener("blur", hideReactionPointer);
    window.addEventListener("scroll", hideReactionPointer, { passive: true });
    document.addEventListener("astro:before-swap", hideReactionPointer);
}

export function showReactionPointer(meta: ReactionMeta, x: number, y: number): void {
    if (!supportsFinePointer()) return;
    const els = getPointerElements();
    if (activeId !== meta.id) {
        activeId = meta.id;
        els.root.style.setProperty("--rx-accent", meta.color);
        els.icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none">${meta.svgInner}</svg>`;
        els.pill.textContent = meta.label;
    }
    els.root.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    els.root.dataset.visible = "true";
}

export function moveReactionPointer(meta: ReactionMeta, x: number, y: number): void {
    if (!pointerEls || activeId !== meta.id || pointerEls.root.dataset.visible !== "true") {
        showReactionPointer(meta, x, y);
        return;
    }
    pointerEls.root.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
}

export function setReactionPointerPressed(pressed: boolean): void {
    if (!pointerEls) return;
    pointerEls.root.dataset.pressed = pressed ? "true" : "false";
}
