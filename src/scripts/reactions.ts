import { playReactionSound, playSound } from "./sound";
import {
    emptyReactionCounts,
    formatReactionCount,
    isReactionId,
    MAX_REACTIONS_PER_USER,
    normalizeReactionCounts,
    REACTIONS,
    type ReactionCounts,
    type ReactionId,
    type ReactionMeta,
} from "../utils/reactions";
import { spawnCoolParticles } from "./reactions/particles";
import {
    bindGlobalPointerDismiss,
    hideReactionPointer,
    moveReactionPointer,
    setReactionPointerPressed,
    showReactionPointer,
} from "./reactions/pointer";

const REACTION_MAP = new Map<ReactionId, ReactionMeta>(
    REACTIONS.map((item) => [item.id, item]),
);

function readUserCounts(slug: string): ReactionCounts {
    try {
        const raw = localStorage.getItem(`srikresna-reactions:${slug}`);
        if (!raw) return emptyReactionCounts();
        const parsed = normalizeReactionCounts(JSON.parse(raw));
        for (const item of REACTIONS) {
            parsed[item.id] = Math.min(MAX_REACTIONS_PER_USER, parsed[item.id]);
        }
        return parsed;
    } catch {
        return emptyReactionCounts();
    }
}

function writeUserCounts(slug: string, counts: ReactionCounts): void {
    try {
        localStorage.setItem(`srikresna-reactions:${slug}`, JSON.stringify(counts));
    } catch {
        return;
    }
}

function pulseClass(el: HTMLElement, className: string, ms: number): void {
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
    window.setTimeout(() => {
        el.classList.remove(className);
    }, ms);
}

function initReactions(): void {
    const roots = Array.from(
        document.querySelectorAll<HTMLElement>("[data-reactions-root]"),
    ).filter((el) => el.dataset.rxBound !== "1");

    if (roots.length === 0) return;
    bindGlobalPointerDismiss();

    const bySlug = new Map<string, HTMLElement[]>();
    for (const root of roots) {
        const slug = root.dataset.slug?.trim();
        if (!slug) continue;
        root.dataset.rxBound = "1";
        const list = bySlug.get(slug) ?? [];
        list.push(root);
        bySlug.set(slug, list);
    }

    for (const [slug, slugRoots] of bySlug) {
        const serverCounts = emptyReactionCounts();
        const userCounts = readUserCounts(slug);
        const pendingDelta = emptyReactionCounts();
        const flushTimers = new Map<ReactionId, number>();

        function renderAll(): void {
            for (const root of slugRoots) {
                root.querySelectorAll<HTMLButtonElement>("[data-reaction-btn]").forEach((btn) => {
                    const id = btn.dataset.reactionBtn;
                    if (!isReactionId(id)) return;
                    const meta = REACTION_MAP.get(id);
                    const total = serverCounts[id];
                    const mine = userCounts[id];

                    btn.dataset.count = String(total);
                    btn.dataset.userCount = String(mine);
                    btn.dataset.active = mine > 0 ? "true" : "false";
                    btn.setAttribute(
                        "aria-label",
                        `${meta?.label ?? id}: ${formatReactionCount(total)} reactions (${mine} of ${MAX_REACTIONS_PER_USER} from you)`,
                    );

                    const countEl = btn.querySelector<HTMLElement>("[data-rx-count]");
                    if (countEl) countEl.textContent = formatReactionCount(total);

                    btn.querySelectorAll<HTMLElement>("[data-rx-pip]").forEach((pip) => {
                        const pipIndex = Number(pip.dataset.rxPip);
                        pip.dataset.filled = pipIndex <= mine ? "true" : "false";
                    });
                });
            }
        }

        async function flushReaction(id: ReactionId, keepalive = false): Promise<void> {
            const delta = pendingDelta[id];
            if (delta <= 0) return;
            pendingDelta[id] = 0;

            const timer = flushTimers.get(id);
            if (timer) {
                window.clearTimeout(timer);
                flushTimers.delete(id);
            }

            try {
                const res = await fetch("/api/reactions", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ slug, reaction: id, delta }),
                    keepalive,
                });
                if (!res.ok) return;
                const payload = (await res.json()) as { counts?: ReactionCounts };
                if (payload.counts) {
                    const normalized = normalizeReactionCounts(payload.counts);
                    for (const item of REACTIONS) {
                        serverCounts[item.id] = Math.max(
                            normalized[item.id],
                            pendingDelta[item.id] > 0 ? serverCounts[item.id] : normalized[item.id],
                        );
                    }
                    renderAll();
                }
            } catch {
                return;
            }
        }

        function scheduleFlush(id: ReactionId): void {
            const existing = flushTimers.get(id);
            if (existing) window.clearTimeout(existing);
            const timer = window.setTimeout(() => {
                flushTimers.delete(id);
                void flushReaction(id, false);
            }, 420);
            flushTimers.set(id, timer);
        }

        window.addEventListener("pagehide", () => {
            for (const item of REACTIONS) {
                if (pendingDelta[item.id] > 0) void flushReaction(item.id, true);
            }
        });

        for (const root of slugRoots) {
            root.addEventListener("pointerleave", hideReactionPointer);

            root.querySelectorAll<HTMLButtonElement>("[data-reaction-btn]").forEach((btn) => {
                const id = btn.dataset.reactionBtn;
                if (!isReactionId(id)) return;
                const meta = REACTION_MAP.get(id);
                if (!meta) return;

                btn.addEventListener("pointerenter", (event) => {
                    if (event.pointerType === "mouse") {
                        showReactionPointer(meta, event.clientX, event.clientY);
                    }
                });

                btn.addEventListener("pointermove", (event) => {
                    if (event.pointerType === "mouse") {
                        moveReactionPointer(meta, event.clientX, event.clientY);
                    }
                });

                btn.addEventListener("pointerleave", hideReactionPointer);

                btn.addEventListener("pointerdown", (event) => {
                    if (event.pointerType === "mouse") setReactionPointerPressed(true);
                });

                btn.addEventListener("pointerup", () => setReactionPointerPressed(false));

                btn.addEventListener("click", () => {
                    const iconWrap = btn.querySelector<HTMLElement>(".rx-icon-wrap") ?? btn;
                    const currentMine = userCounts[id];

                    if (currentMine >= MAX_REACTIONS_PER_USER) {
                        pulseClass(btn, "is-maxed", 320);
                        spawnCoolParticles(iconWrap, meta, "maxed", currentMine);
                        void playSound("tick", { volume: 0.14, playbackRate: 0.85 });
                        return;
                    }

                    const nextMine = currentMine + 1;
                    userCounts[id] = nextMine;
                    serverCounts[id] += 1;
                    pendingDelta[id] += 1;
                    writeUserCounts(slug, userCounts);
                    renderAll();

                    const isBurst = nextMine === MAX_REACTIONS_PER_USER;
                    pulseClass(btn, "is-popping", 300);
                    if (isBurst) {
                        pulseClass(btn, "is-bursting", 540);
                        spawnCoolParticles(iconWrap, meta, "burst", nextMine);
                        void playReactionSound(nextMine, true);
                        void flushReaction(id, false);
                    } else {
                        spawnCoolParticles(iconWrap, meta, "tap", nextMine);
                        void playReactionSound(nextMine, false);
                        scheduleFlush(id);
                    }
                });
            });
        }

        renderAll();

        void fetch(`/api/reactions?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
            .then((res) => (res.ok ? res.json() : null))
            .then((data: { counts?: ReactionCounts } | null) => {
                if (!data?.counts) return;
                const fetched = normalizeReactionCounts(data.counts);
                for (const item of REACTIONS) {
                    serverCounts[item.id] = fetched[item.id] + pendingDelta[item.id];
                }
                renderAll();
            })
            .catch(() => {});
    }
}

initReactions();
document.addEventListener("astro:page-load", initReactions);
