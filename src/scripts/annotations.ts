import { playSound, preloadSound } from "./sound";

const WIDE = "(min-width: 94rem)";
const homes = new WeakMap<HTMLElement, ParentNode>();
const noteTexts = new WeakMap<HTMLElement, HTMLElement>();
const noteTimers = new WeakMap<HTMLElement, number>();
const BLOCKS = "p, li, td, th, blockquote, figcaption";
const GAP = 10;

function prefersReducedMotion(): boolean {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function lineOf(note: HTMLElement): DOMRect | null {
    const home = homes.get(note);
    if (!(home instanceof Element)) return null;

    const text = home.querySelector(".annotation-text");
    const node = text
        ? document.createTreeWalker(text, NodeFilter.SHOW_TEXT).nextNode()
        : null;

    if (node && (node.textContent ?? "").length > 0) {
        const range = document.createRange();
        range.setStart(node, 0);
        range.setEnd(node, 1);
        const rect = range.getBoundingClientRect();
        if (rect.height > 0) return rect;
    }

    const rect = home.getBoundingClientRect();
    return rect.height > 0 ? rect : null;
}

function firstLine(note: HTMLElement): DOMRect | null {
    const walker = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if ((node.textContent ?? "").length === 0) continue;
        const range = document.createRange();
        range.setStart(node, 0);
        range.setEnd(node, 1);
        const rect = range.getBoundingClientRect();
        if (rect.height > 0) return rect;
    }
    return null;
}

function writeNote(note: HTMLElement, withSound: boolean, replay = false): void {
    if (prefersReducedMotion()) {
        note.dataset.noteState = "done";
        const phrase = noteTexts.get(note);
        if (phrase) phrase.dataset.highlightState = "done";
        return;
    }

    if (!replay && note.dataset.noteState !== "pending") return;

    const prevTimer = noteTimers.get(note);
    if (prevTimer) window.clearTimeout(prevTimer);

    const phrase = noteTexts.get(note);
    if (replay) {
        note.dataset.noteState = "pending";
        if (phrase) phrase.dataset.highlightState = "pending";
        void note.offsetWidth;
    }

    const durationMs = Number(note.dataset.noteDuration) || 1000;
    if (phrase) phrase.dataset.highlightState = "done";
    note.dataset.noteState = "writing";

    if (withSound) {
        void playSound("write", { durationMs });
    }

    const timer = window.setTimeout(() => {
        note.dataset.noteState = "done";
        noteTimers.delete(note);
    }, durationMs + 220);
    noteTimers.set(note, timer);
}

function prepareNote(note: HTMLElement): void {
    if (note.dataset.notePrepared === "true") return;
    note.dataset.notePrepared = "true";

    const home = homes.get(note) ?? note.parentNode;
    if (home instanceof Element) {
        const phrase = home.querySelector<HTMLElement>(".annotation-text");
        if (phrase) {
            noteTexts.set(note, phrase);
            phrase.dataset.hasNote = "true";
            phrase.addEventListener("click", () => writeNote(note, true, true));
        }
    }

    const original = note.textContent ?? "";
    const chars = Array.from(original);
    const inkCount = chars.filter((ch) => !/\s/.test(ch)).length;
    const durationMs = Math.min(1650, Math.max(680, inkCount * 22));
    const stepMs = inkCount > 1 ? (durationMs - 140) / (inkCount - 1) : 0;

    note.dataset.noteDuration = String(Math.round(durationMs));
    note.setAttribute("title", "Click to replay handwritten note");

    const fragment = document.createDocumentFragment();
    let inkIndex = 0;
    for (const ch of chars) {
        if (/\s/.test(ch)) {
            fragment.appendChild(document.createTextNode(ch));
            continue;
        }
        const span = document.createElement("span");
        span.className = "ann-ch";
        span.style.setProperty("--ch-delay", `${Math.round(inkIndex * stepMs)}ms`);
        span.textContent = ch;
        fragment.appendChild(span);
        inkIndex += 1;
    }

    note.textContent = "";
    note.appendChild(fragment);

    if (!prefersReducedMotion()) {
        note.dataset.noteState = "pending";
        const phrase = noteTexts.get(note);
        if (phrase) phrase.dataset.highlightState = "pending";
    } else {
        note.dataset.noteState = "done";
    }

    note.addEventListener("click", () => writeNote(note, true, true));
}

let revealObserver: IntersectionObserver | null = null;
let preloadBound = false;

function setupReveal(notes: HTMLElement[]): void {
    if (notes.length === 0) return;

    if (!preloadBound) {
        preloadBound = true;
        window.addEventListener(
            "pointerdown",
            () => {
                preloadSound("write");
            },
            { once: true, passive: true },
        );
    }

    if (prefersReducedMotion()) {
        for (const note of notes) {
            note.dataset.noteState = "done";
            const phrase = noteTexts.get(note);
            if (phrase) phrase.dataset.highlightState = "done";
        }
        return;
    }

    if (revealObserver) revealObserver.disconnect();

    revealObserver = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const note = entry.target as HTMLElement;
                revealObserver?.unobserve(note);
                writeNote(note, true, false);
            }
        },
        {
            rootMargin: "-8% 0px -14% 0px",
            threshold: 0.1,
        },
    );

    for (const note of notes) {
        if (note.dataset.noteState === "pending") {
            revealObserver.observe(note);
        }
    }
}

function place() {
    const wide = window.matchMedia(WIDE).matches;
    const allNotes: HTMLElement[] = [];

    for (const prose of document.querySelectorAll<HTMLElement>(".blog-prose")) {
        const notes = Array.from(
            prose.querySelectorAll<HTMLElement>(".annotation-note"),
        );
        if (notes.length === 0) continue;

        for (const note of notes) {
            if (!homes.has(note) && note.parentNode) {
                homes.set(note, note.parentNode);
            }
            prepareNote(note);
            allNotes.push(note);
        }

        if (!wide) {
            for (const note of notes) {
                note.style.removeProperty("--note-top");
                const home = homes.get(note);
                const block =
                    (home instanceof Element
                        ? home.closest<HTMLElement>(BLOCKS)
                        : null) ?? null;
                if (block && note.parentNode !== block) block.appendChild(note);
            }
            continue;
        }

        for (const note of notes) {
            const home = homes.get(note);
            if (home && note.parentNode !== home) home.appendChild(note);
        }

        const top = prose.getBoundingClientRect().top;
        let floor = 0;

        for (const note of notes) {
            const line = lineOf(note);
            const home = homes.get(note);
            const block =
                (home instanceof Element
                    ? home.closest<HTMLElement>(BLOCKS)
                    : null) ?? null;
            const blockRect = block?.getBoundingClientRect() ?? null;

            const boxTop = note.getBoundingClientRect().top;
            const first = firstLine(note);
            const lineOffset = first ? first.top - boxTop : 0;
            const height = note.getBoundingClientRect().height;

            let placed = line ? line.top - top - lineOffset : floor;

            if (blockRect) {
                const blockTop = blockRect.top - top;
                const blockBottom = blockRect.bottom - top;
                if (placed + height > blockBottom) {
                    placed = Math.max(blockTop, blockBottom - height);
                }
            }

            placed = Math.max(placed, floor);
            note.style.setProperty("--note-top", `${Math.round(placed)}px`);

            floor = placed + note.getBoundingClientRect().height + GAP;
        }
    }

    setupReveal(allNotes);
}

let queued = false;
function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
        queued = false;
        place();
    });
}

place();
document.addEventListener("astro:page-load", schedule);
window.addEventListener("resize", schedule, { passive: true });

const observer = new ResizeObserver(schedule);
for (const prose of document.querySelectorAll<HTMLElement>(".blog-prose")) {
    observer.observe(prose);
}
document.fonts?.ready.then(schedule);
