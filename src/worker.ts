import { handleGuestbook } from "./worker/guestbook";
import { handleMusic } from "./worker/music";
import { handleReactions } from "./worker/reactions";
import type { ExecutionContextLike, WorkerEnv } from "./worker/types";

export default {
    async fetch(
        request: Request,
        env: WorkerEnv,
        ctx: ExecutionContextLike,
    ): Promise<Response> {
        const { pathname } = new URL(request.url);
        if (pathname === "/api/music" || pathname === "/api/lastfm") {
            return handleMusic(request, env, ctx);
        }
        if (pathname === "/api/guestbook") {
            return handleGuestbook(request, env);
        }
        if (pathname === "/api/reactions") {
            return handleReactions(request, env);
        }
        return env.ASSETS.fetch(request);
    },
};
