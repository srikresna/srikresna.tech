export const REACTION_IDS = [
    "insight",
    "clap",
    "fire",
    "brain",
    "heart",
] as const;

export type ReactionId = (typeof REACTION_IDS)[number];

export type ReactionCounts = Record<ReactionId, number>;

export interface ReactionMeta {
    id: ReactionId;
    label: string;
    color: string;
    svgInner: string;
}

export const MAX_REACTIONS_PER_USER = 5;

export const REACTIONS: readonly ReactionMeta[] = [
    {
        id: "insight",
        label: "Insightful",
        color: "#b88228",
        svgInner:
            '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.7 10.7c.7.6 1.2 1.4 1.3 2.3h4.8c.1-.9.6-1.7 1.3-2.3A6 6 0 0 0 12 3Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 7v2M15.5 9.5l-1.4 1.4M8.5 9.5l1.4 1.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    },
    {
        id: "clap",
        label: "Respect",
        color: "#b95046",
        svgInner:
            '<path d="M11.3 6.2 9.4 4.3a1.3 1.3 0 0 0-1.9 1.8l1.7 1.8-3.4-3.4a1.3 1.3 0 0 0-1.8 1.9l4.1 4.1-2.5-2.5a1.3 1.3 0 1 0-1.8 1.8l5 5.1c2.2 2.2 5.7 2.2 7.9 0 2.1-2.1 2.2-5.4.3-7.7l-3.6-4.1a1.3 1.3 0 0 0-2 1.7l1.8 2.1-1.9-1.9Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.5 3.2v2.2M19.8 5.2l-1.7 1.3M20.8 9.2h-2.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    },
    {
        id: "fire",
        label: "Fire",
        color: "#d45c22",
        svgInner:
            '<path d="M12.6 2.8c.5 3.1-1.8 4.9-2.8 6.4-.8 1.2-.5 2.4.4 3 .9.5 2-.1 2.4-1.3 1.6 1.5 2.9 3.4 2.9 5.5 0 2.7-2 4.8-4.8 4.8-3.2 0-5.4-2.5-5.4-5.7 0-3.3 2.1-5.8 4-7.9 1.1-1.2 2.2-2.7 3.3-4.8Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 18.4c-1.1 0-1.9-.9-1.9-2 0-1 .7-1.9 1.7-2.6.8.7 1.9 1.5 1.9 2.7 0 1.1-.7 1.9-1.7 1.9Z" fill="currentColor"/>',
    },
    {
        id: "brain",
        label: "Mind blown",
        color: "#466294",
        svgInner:
            '<path d="M9.5 4.5a3 3 0 0 0-3 2.8A3.2 3.2 0 0 0 4 10.4a3.2 3.2 0 0 0 1.3 2.6A3.2 3.2 0 0 0 7 18.8a2.8 2.8 0 0 0 5-.2V6.3a2.5 2.5 0 0 0-2.5-1.8Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/><path d="M14.5 4.5a3 3 0 0 1 3 2.8 3.2 3.2 0 0 1 2.5 3.1 3.2 3.2 0 0 1-1.3 2.6 3.2 3.2 0 0 1-1.7 5.8 2.8 2.8 0 0 1-5-.2V6.3a2.5 2.5 0 0 1 2.5-1.8Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.5 10.5c1 0 1.5.6 1.5 1.4M15.5 10.5c-1 0-1.5.6-1.5 1.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    },
    {
        id: "heart",
        label: "Love",
        color: "#b3455d",
        svgInner:
            '<path d="M12 20.4s-7.4-4.7-9.1-8.9C1.7 8.4 3.6 5 7 5c2 0 3.6 1.1 5 2.9C13.4 6.1 15 5 17 5c3.4 0 5.3 3.4 4.1 6.5-1.7 4.2-9.1 8.9-9.1 8.9Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    },
];

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,98}[a-z0-9]?$/;

export function isValidReactionSlug(slug: unknown): slug is string {
    return typeof slug === "string" && SLUG_RE.test(slug);
}

export function isReactionId(value: unknown): value is ReactionId {
    return (
        typeof value === "string" &&
        (REACTION_IDS as readonly string[]).includes(value)
    );
}

export function emptyReactionCounts(): ReactionCounts {
    return {
        insight: 0,
        clap: 0,
        fire: 0,
        brain: 0,
        heart: 0,
    };
}

export function normalizeReactionCounts(raw: unknown): ReactionCounts {
    const out = emptyReactionCounts();
    if (!raw || typeof raw !== "object") return out;
    const obj = raw as Record<string, unknown>;
    for (const id of REACTION_IDS) {
        const val = Number(obj[id]);
        out[id] = Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
    }
    return out;
}

export function formatReactionCount(count: number): string {
    return count.toLocaleString("en-US");
}
