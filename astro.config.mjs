import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import icon from "astro-icon";
import sitemap from "@astrojs/sitemap";
import { satteri } from "@astrojs/markdown-satteri";
import marginAnnotations from "./src/plugins/marginAnnotations.mjs";
import { devApiMiddleware } from "./src/dev/apiMiddleware.mjs";

const NOT_INDEXED = ["/blog-rss.xml"];

const LAB_ROUTES = [
    ["/lab", "index.astro"],
    ["/lab/tokens", "tokens.astro"],
    ["/lab/components", "components/index.astro"],
    [
        "/lab/components/preview/[component]",
        "components/preview/[component].astro",
    ],
];

const devOnlyLab = () => ({
    name: "dev-only-lab",
    hooks: {
        "astro:config:setup": ({ command, injectRoute }) => {
            if (command !== "dev") return;
            for (const [pattern, file] of LAB_ROUTES) {
                injectRoute({ pattern, entrypoint: `./src/pages/_lab/${file}` });
            }
        },
    },
});

export default defineConfig({
    site: "https://srikresna.tech",
    cacheDir: "./node_modules/.cache/astro",
    integrations: [
        icon(),
        devOnlyLab(),
        devApiMiddleware(),
        sitemap({
            filter: (page) => {
                const path = new URL(page).pathname.replace(/\/$/, "");
                return !NOT_INDEXED.includes(path);
            },
        }),
    ],
    markdown: {
        processor: satteri({ hastPlugins: [marginAnnotations] }),
    },
    vite: {
        plugins: [tailwindcss()],
    },
    build: {
        inlineStylesheets: "auto",
    },
});
