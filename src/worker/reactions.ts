import {
    isReactionId,
    isValidReactionSlug,
    MAX_REACTIONS_PER_USER,
    normalizeReactionCounts,
    type ReactionCounts,
} from "../utils/reactions";
import { getClientIp, hashIp, jsonResponse } from "./http";
import type { WorkerEnv } from "./types";

export async function handleReactions(
    request: Request,
    env: WorkerEnv,
): Promise<Response> {
    const kv = env.REACTIONS_KV;
    if (!kv) {
        return jsonResponse({ error: "Reactions storage unavailable." }, 503, "no-store");
    }

    if (request.method === "GET") {
        const url = new URL(request.url);
        const slug = url.searchParams.get("slug")?.trim() ?? "";
        if (!isValidReactionSlug(slug)) {
            return jsonResponse({ error: "Invalid blog slug." }, 400, "no-store");
        }
        const stored = await kv.get<ReactionCounts>(`reactions:${slug}`, "json");
        return jsonResponse(
            { slug, counts: normalizeReactionCounts(stored) },
            200,
            "no-store",
        );
    }

    if (request.method === "POST") {
        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return jsonResponse({ error: "Invalid JSON body." }, 400, "no-store");
        }

        const payload = body as {
            slug?: unknown;
            reaction?: unknown;
            delta?: unknown;
        };
        if (!isValidReactionSlug(payload?.slug)) {
            return jsonResponse({ error: "Invalid blog slug." }, 400, "no-store");
        }
        if (!isReactionId(payload?.reaction)) {
            return jsonResponse({ error: "Invalid reaction type." }, 400, "no-store");
        }

        const rawDelta = Math.floor(Number(payload?.delta ?? 1));
        const requestedDelta = Number.isFinite(rawDelta)
            ? Math.max(1, Math.min(MAX_REACTIONS_PER_USER, rawDelta))
            : 1;

        const slug = payload.slug;
        const reaction = payload.reaction;
        const ipHash = await hashIp(getClientIp(request), "srikresna-gb");
        const ipKey = `rlr:${ipHash}:${slug}`;
        const countsKey = `reactions:${slug}`;

        const [storedCounts, storedIp] = await Promise.all([
            kv.get<ReactionCounts>(countsKey, "json"),
            kv.get<ReactionCounts>(ipKey, "json"),
        ]);

        const counts = normalizeReactionCounts(storedCounts);
        const ipCounts = normalizeReactionCounts(storedIp);
        const remaining = Math.max(0, MAX_REACTIONS_PER_USER - ipCounts[reaction]);
        const accepted = Math.min(remaining, requestedDelta);

        if (accepted > 0) {
            counts[reaction] += accepted;
            ipCounts[reaction] += accepted;
            await Promise.all([
                kv.put(countsKey, JSON.stringify(counts)),
                kv.put(ipKey, JSON.stringify(ipCounts), { expirationTtl: 86_400 }),
            ]);
        }

        return jsonResponse({ slug, counts, accepted }, 200, "no-store");
    }

    return jsonResponse({ error: "Method not allowed." }, 405, "no-store");
}
