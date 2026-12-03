import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { loadEnv } from "vite";

function sendJson(res, status = 200, data = {}) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function readJsonFile(filePath, fallback) {
    try {
        const raw = await fs.readFile(filePath, "utf8");
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

async function writeJsonFile(filePath, data) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

export function devApiMiddleware() {
    return {
        name: "dev-api-middleware",
        hooks: {
            "astro:server:setup": ({ server }) => {
                const env = loadEnv(server.config.mode, process.cwd(), "");
                const guestbookFile = path.join(process.cwd(), ".astro", "guestbook-dev.json");
                const reactionsFile = path.join(process.cwd(), ".astro", "reactions-dev.json");

                server.middlewares.use(async (req, res, next) => {
                    if (!req.url || !req.url.startsWith("/api/")) {
                        return next();
                    }

                    if (req.url.startsWith("/api/music") || req.url.startsWith("/api/lastfm")) {
                        const username =
                            env.LISTENBRAINZ_USERNAME ||
                            process.env.LISTENBRAINZ_USERNAME ||
                            "srikresna";
                        const token = env.LISTENBRAINZ_TOKEN || process.env.LISTENBRAINZ_TOKEN;
                        try {
                            const url = new URL(req.url, "http://localhost");
                            const view = url.searchParams.get("view") === "full" ? "full" : "now";
                            const periodParam = url.searchParams.get("period");
                            const mod = await server.ssrLoadModule("/src/utils/listenbrainz.ts");
                            const period = mod.isMusicPeriod(periodParam)
                                ? periodParam
                                : "overall";
                            const payload =
                                view === "full"
                                    ? await mod.fetchMusicSnapshot(username, period, token)
                                    : await mod.fetchNowPlaying(username, token);
                            sendJson(res, 200, payload);
                        } catch {
                            sendJson(res, 502, { error: "ListenBrainz unavailable" });
                        }
                        return;
                    }

                    if (req.url.startsWith("/api/guestbook")) {
                        const mod = await server.ssrLoadModule("/src/utils/guestbook.ts");
                        if (req.method === "GET") {
                            const raw = await readJsonFile(guestbookFile, []);
                            const entries = Array.isArray(raw) ? raw : [];
                            sendJson(res, 200, { entries, total: entries.length });
                            return;
                        }
                        if (req.method === "POST") {
                            let body;
                            try {
                                body = await readJsonBody(req);
                            } catch {
                                sendJson(res, 400, { error: "Invalid JSON body." });
                                return;
                            }
                            const validated = mod.validateGuestbookSubmission(body);
                            if (!validated.ok) {
                                sendJson(res, validated.status, { error: validated.error });
                                return;
                            }
                            const raw = await readJsonFile(guestbookFile, []);
                            const entries = Array.isArray(raw) ? raw : [];
                            const placement = mod.computeCardPlacement(entries.length);
                            const entry = {
                                id: crypto.randomUUID(),
                                author: validated.data.author,
                                message: validated.data.message,
                                drawing: validated.data.drawing,
                                x: placement.x,
                                y: placement.y,
                                rotation: placement.rotation,
                                createdAt: new Date().toISOString(),
                            };
                            entries.unshift(entry);
                            await writeJsonFile(
                                guestbookFile,
                                entries.slice(0, mod.GUESTBOOK_LIMITS.maxEntries),
                            );
                            sendJson(res, 201, { entry });
                            return;
                        }
                        if (req.method === "DELETE") {
                            const reqUrl = new URL(req.url, "http://localhost");
                            const id = reqUrl.searchParams.get("id")?.trim() || "";
                            const raw = await readJsonFile(guestbookFile, []);
                            const entries = Array.isArray(raw) ? raw : [];
                            const nextEntries = entries.filter((item) => item.id !== id);
                            await writeJsonFile(guestbookFile, nextEntries);
                            sendJson(res, 200, {
                                deleted: nextEntries.length !== entries.length,
                                id,
                            });
                            return;
                        }
                        sendJson(res, 405, { error: "Method not allowed." });
                        return;
                    }

                    if (req.url.startsWith("/api/reactions")) {
                        const mod = await server.ssrLoadModule("/src/utils/reactions.ts");
                        if (req.method === "GET") {
                            const reqUrl = new URL(req.url, "http://localhost");
                            const slug = reqUrl.searchParams.get("slug")?.trim() || "";
                            if (!mod.isValidReactionSlug(slug)) {
                                sendJson(res, 400, { error: "Invalid blog slug." });
                                return;
                            }
                            const all = await readJsonFile(reactionsFile, {});
                            sendJson(res, 200, {
                                slug,
                                counts: mod.normalizeReactionCounts(all?.[slug]),
                            });
                            return;
                        }
                        if (req.method === "POST") {
                            let body;
                            try {
                                body = await readJsonBody(req);
                            } catch {
                                sendJson(res, 400, { error: "Invalid JSON body." });
                                return;
                            }
                            if (!mod.isValidReactionSlug(body?.slug)) {
                                sendJson(res, 400, { error: "Invalid blog slug." });
                                return;
                            }
                            if (!mod.isReactionId(body?.reaction)) {
                                sendJson(res, 400, { error: "Invalid reaction type." });
                                return;
                            }
                            const rawDelta = Math.floor(Number(body?.delta ?? 1));
                            const accepted = Number.isFinite(rawDelta)
                                ? Math.max(1, Math.min(mod.MAX_REACTIONS_PER_USER, rawDelta))
                                : 1;
                            const all = await readJsonFile(reactionsFile, {});
                            const store = all && typeof all === "object" ? all : {};
                            const counts = mod.normalizeReactionCounts(store[body.slug]);
                            counts[body.reaction] += accepted;
                            store[body.slug] = counts;
                            await writeJsonFile(reactionsFile, store);
                            sendJson(res, 200, { slug: body.slug, counts, accepted });
                            return;
                        }
                        sendJson(res, 405, { error: "Method not allowed." });
                        return;
                    }

                    return next();
                });

                const middleware = server.middlewares.stack.pop();
                if (middleware) server.middlewares.stack.unshift(middleware);
            },
        },
    };
}
