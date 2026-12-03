import { existsSync } from "node:fs";
import * as Alchemy from "alchemy";
import { Stage } from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";

if (existsSync(".env")) {
    process.loadEnvFile(".env");
}

/*
  The site is static: Astro writes 15 pages and a feed into `dist/`, and nothing
  runs on request. `Website.StaticSite` is the right resource for that — it runs
  the build, content-hashes `dist/`, and uploads it as Worker static assets with
  no Worker code in front. Cloudflare's asset layer answers every request, which
  is free and never invokes a Worker.

  Two files in `public/` are read by that layer, not served: `_headers` (caching
  and security headers) and `robots.txt`. Workers static assets parse the same
  `_headers` format Pages does, so the caching rules survive the move.

  `notFoundHandling: "404-page"` serves `dist/404.html` for unmatched paths,
  which is the file Astro already emits.
*/
export default Alchemy.Stack(
    "srikresna-tech",
    {
        providers: Cloudflare.providers(),
        state: Cloudflare.state(),
    },
    Effect.gen(function* () {
        /*
          The custom domain belongs to production only. Every other stage gets
          the generated `*.workers.dev` URL, so a test deploy never has to wait
          for DNS or risk pointing the live domain at unfinished work.
        */
        const stage = yield* Stage;
        const listenBrainzToken = process.env.LISTENBRAINZ_TOKEN;
        const guestbookAdminToken = process.env.GUESTBOOK_ADMIN_TOKEN;
        const guestbookKv = yield* Cloudflare.KV.Namespace("GuestbookKV");
        const reactionsKv = yield* Cloudflare.KV.Namespace("ReactionsKV");

        const site = yield* Cloudflare.Website.StaticSite("Website", {
            command: "node node_modules/astro/bin/astro.mjs build",
            outdir: "dist",
            main: "./src/worker.ts",
            env: {
                LISTENBRAINZ_USERNAME: process.env.LISTENBRAINZ_USERNAME ?? "srikresna",
                ...(listenBrainzToken
                    ? { LISTENBRAINZ_TOKEN: Redacted.make(listenBrainzToken) }
                    : {}),
                GUESTBOOK_KV: guestbookKv,
                REACTIONS_KV: reactionsKv,
                ...(guestbookAdminToken
                    ? { GUESTBOOK_ADMIN_TOKEN: Redacted.make(guestbookAdminToken) }
                    : {}),
            },
            dev: {
                command: "npx astro dev",
                url: "http://localhost:4321",
            },
            domain: stage === "prod" ? "srikresna.tech" : undefined,
            assets: {
                notFoundHandling: "404-page",
                runWorkerFirst: ["/api/*"],
            },
            /*
              Rebuild only when something that can change the output changes.
              The default hashes every non-gitignored file in `cwd`, which would
              include `dist/` itself and make the memo useless.
            */
            memo: {
                include: [
                    "src/**",
                    "public/**",
                    "assets/**",
                    "scripts/**",
                    "astro.config.mjs",
                    "package.json",
                    "package-lock.json",
                    "tsconfig.json",
                ],
            },
        });

        return {
            stage,
            url: site.url,
        };
    }),
);
