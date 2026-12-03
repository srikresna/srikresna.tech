export interface GuestbookEntry {
    id: string;
    author: string;
    message: string;
    drawing: string;
    x: number;
    y: number;
    rotation: number;
    createdAt: string;
}

export interface GuestbookSubmission {
    caption?: unknown;
    author?: unknown;
    message?: unknown;
    drawing?: unknown;
    website?: unknown;
}

export interface ValidatedSubmission {
    author: string;
    message: string;
    drawing: string;
}

export const GUESTBOOK_LIMITS = {
    maxAuthorLength: 40,
    maxMessageLength: 120,
    minDrawingLength: 200,
    maxDrawingLength: 200_000,
    maxEntries: 120,
    rateWindowMs: 10 * 60 * 1000,
    rateMaxPerWindow: 5,
    cooldownMs: 12 * 1000,
} as const;

const DATA_URL_PREFIX = /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/;

function cleanText(value: unknown, maxLen: number): string {
    if (typeof value !== "string") return "";
    return value
        .replace(/[\u0000-\u001F\u007F]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maxLen);
}

export function validateGuestbookSubmission(
    raw: unknown,
): { ok: true; data: ValidatedSubmission } | { ok: false; error: string; status: number } {
    if (!raw || typeof raw !== "object") {
        return { ok: false, error: "Invalid request payload.", status: 400 };
    }

    const input = raw as GuestbookSubmission;
    if (typeof input.website === "string" && input.website.trim().length > 0) {
        return { ok: false, error: "Submission rejected.", status: 400 };
    }

    if (typeof input.drawing !== "string") {
        return { ok: false, error: "Draw a quick sketch first.", status: 400 };
    }

    const drawing = input.drawing.trim();
    if (
        drawing.length < GUESTBOOK_LIMITS.minDrawingLength ||
        drawing.length > GUESTBOOK_LIMITS.maxDrawingLength ||
        !DATA_URL_PREFIX.test(drawing)
    ) {
        return { ok: false, error: "Invalid or oversized drawing.", status: 400 };
    }

    const caption = cleanText(input.caption, GUESTBOOK_LIMITS.maxMessageLength);
    const author = cleanText(input.author, GUESTBOOK_LIMITS.maxAuthorLength);
    const message = caption || cleanText(input.message, GUESTBOOK_LIMITS.maxMessageLength);

    if (!message) {
        return {
            ok: false,
            error: "Write a short note or your name before pinning.",
            status: 400,
        };
    }

    return {
        ok: true,
        data: { author, message, drawing },
    };
}

export function computeCardPlacement(index: number): {
    x: number;
    y: number;
    rotation: number;
} {
    const slots: readonly [number, number][] = [
        [72, 6],
        [6, 42],
        [74, 42],
        [24, 5],
        [54, 5],
        [14, 24],
        [64, 22],
        [38, 4],
    ];
    if (index < slots.length) {
        const [baseX, baseY] = slots[index];
        const x = Math.round((baseX + (Math.random() - 0.5) * 6) * 10) / 10;
        const y = Math.round((baseY + (Math.random() - 0.5) * 5) * 10) / 10;
        const rotation = Math.round(((Math.random() - 0.5) * 11) * 10) / 10;
        return { x, y, rotation };
    }
    const phi = 0.61803398875;
    const u = ((index + 1) * phi) % 1;
    const v = ((index + 1) * 0.38196601125 + 0.13) % 1;
    const jitterX = (Math.random() - 0.5) * 8;
    const jitterY = (Math.random() - 0.5) * 6;
    const x = Math.round(Math.min(78, Math.max(3, 4 + u * 72 + jitterX)) * 10) / 10;
    const y = Math.round(Math.min(62, Math.max(3, 4 + v * 54 + jitterY)) * 10) / 10;
    const rotation = Math.round(((Math.random() - 0.5) * 12) * 10) / 10;
    return { x, y, rotation };
}

export function formatCardDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
    });
}
