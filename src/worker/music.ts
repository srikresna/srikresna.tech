import {
    fetchMusicSnapshot,
    fetchNowPlaying,
    isMusicPeriod,
} from "../utils/listenbrainz";
import { jsonResponse } from "./http";
import type { ExecutionContextLike, WorkerEnv } from "./types";

export async function handleMusic(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContextLike,
): Promise<Response> {
    if (request.method !== "GET") {
        return jsonResponse({ error: "Method not allowed" }, 405, "no-store");
    }

    const username = env.LISTENBRAINZ_USERNAME || "srikresna";
    const token = env.LISTENBRAINZ_TOKEN;

    const url = new URL(request.url);
    const view = url.searchParams.get("view") === "full" ? "full" : "now";
    const periodParam = url.searchParams.get("period");
    const period = isMusicPeriod(periodParam) ? periodParam : "overall";

    const cacheKeyUrl = new URL(url.origin + "/api/music");
    cacheKeyUrl.searchParams.set("view", view);
    if (view === "full") cacheKeyUrl.searchParams.set("period", period);
    const cacheKey = new Request(cacheKeyUrl.toString(), { method: "GET" });

    const edgeCache =
        typeof caches !== "undefined"
            ? (caches as unknown as { default?: Cache }).default
            : undefined;

    if (edgeCache) {
        const cached = await edgeCache.match(cacheKey);
        if (cached) return cached;
    }

    const payload =
        view === "full"
            ? await fetchMusicSnapshot(username, period, token)
            : await fetchNowPlaying(username, token);

    const cacheControl =
        view === "full"
            ? "public, max-age=45, s-maxage=45, stale-while-revalidate=120"
            : "public, max-age=20, s-maxage=20, stale-while-revalidate=60";

    const response = jsonResponse(payload, 200, cacheControl);

    if (edgeCache) {
        ctx.waitUntil(edgeCache.put(cacheKey, response.clone()));
    }

    return response;
}
