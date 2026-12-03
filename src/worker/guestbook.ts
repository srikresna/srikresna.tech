import {
    computeCardPlacement,
    GUESTBOOK_LIMITS,
    validateGuestbookSubmission,
    type GuestbookEntry,
} from "../utils/guestbook";
import { getClientIp, hashIp, jsonResponse, timingSafeEqual } from "./http";
import type { KVNamespaceLike, WorkerEnv } from "./types";

interface RateRecord {
    timestamps: number[];
}

const ENTRIES_KEY = "guestbook:entries";

async function readEntries(kv: KVNamespaceLike): Promise<GuestbookEntry[]> {
    const stored = await kv.get<GuestbookEntry[]>(ENTRIES_KEY, "json");
    return Array.isArray(stored) ? stored : [];
}

export async function handleGuestbook(
    request: Request,
    env: WorkerEnv,
): Promise<Response> {
    const kv = env.GUESTBOOK_KV;
    if (!kv) {
        return jsonResponse({ error: "Guestbook storage unavailable." }, 503, "no-store");
    }

    if (request.method === "GET") {
        const entries = await readEntries(kv);
        return jsonResponse({ entries, total: entries.length }, 200, "no-store");
    }

    if (request.method === "POST") {
        const contentLength = Number(request.headers.get("content-length") ?? "0");
        if (contentLength > GUESTBOOK_LIMITS.maxDrawingLength + 4096) {
            return jsonResponse({ error: "Drawing payload too large." }, 413, "no-store");
        }

        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return jsonResponse({ error: "Invalid JSON body." }, 400, "no-store");
        }

        const validated = validateGuestbookSubmission(body);
        if (!validated.ok) {
            return jsonResponse({ error: validated.error }, validated.status, "no-store");
        }

        const ipHash = await hashIp(getClientIp(request), "srikresna-gb");
        const rateKey = `rl:${ipHash}`;
        const now = Date.now();
        const rateData = await kv.get<RateRecord>(rateKey, "json");
        const recent = (rateData?.timestamps ?? []).filter(
            (ts) => now - ts < GUESTBOOK_LIMITS.rateWindowMs,
        );
        const lastTs = recent[recent.length - 1] ?? 0;

        if (lastTs && now - lastTs < GUESTBOOK_LIMITS.cooldownMs) {
            return jsonResponse(
                { error: "Give it a few seconds before pinning another card." },
                429,
                "no-store",
            );
        }

        if (recent.length >= GUESTBOOK_LIMITS.rateMaxPerWindow) {
            return jsonResponse(
                { error: "Too many cards pinned recently. Try again in a few minutes." },
                429,
                "no-store",
            );
        }

        const existing = await readEntries(kv);
        const placement = computeCardPlacement(existing.length);
        const entry: GuestbookEntry = {
            id: crypto.randomUUID(),
            author: validated.data.author,
            message: validated.data.message,
            drawing: validated.data.drawing,
            x: placement.x,
            y: placement.y,
            rotation: placement.rotation,
            createdAt: new Date(now).toISOString(),
        };

        const nextEntries = [entry, ...existing].slice(0, GUESTBOOK_LIMITS.maxEntries);
        await Promise.all([
            kv.put(ENTRIES_KEY, JSON.stringify(nextEntries)),
            kv.put(rateKey, JSON.stringify({ timestamps: [...recent, now] }), {
                expirationTtl: Math.ceil(GUESTBOOK_LIMITS.rateWindowMs / 1000) + 60,
            }),
        ]);

        return jsonResponse({ entry }, 201, "no-store");
    }

    if (request.method === "DELETE") {
        const expected = env.GUESTBOOK_ADMIN_TOKEN;
        if (!expected) {
            return jsonResponse({ error: "Admin moderation not configured." }, 503, "no-store");
        }
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
        if (!token || !timingSafeEqual(token, expected)) {
            return jsonResponse({ error: "Unauthorized." }, 401, "no-store");
        }

        const url = new URL(request.url);
        let id = url.searchParams.get("id")?.trim() ?? "";
        if (!id) {
            try {
                const payload = (await request.json()) as { id?: unknown };
                if (typeof payload?.id === "string") id = payload.id.trim();
            } catch {
                id = "";
            }
        }
        if (!id) {
            return jsonResponse({ error: "Missing entry id." }, 400, "no-store");
        }

        const existing = await readEntries(kv);
        const nextEntries = existing.filter((item) => item.id !== id);
        const deleted = nextEntries.length !== existing.length;
        if (deleted) {
            await kv.put(ENTRIES_KEY, JSON.stringify(nextEntries));
        }

        return jsonResponse({ deleted, id }, 200, "no-store");
    }

    return jsonResponse({ error: "Method not allowed." }, 405, "no-store");
}
