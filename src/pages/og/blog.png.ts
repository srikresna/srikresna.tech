import type { APIRoute } from "astro";
import { site } from "../../data/site";
import { getBlogPosts, getSeries } from "../../utils/blog";
import { renderOgCard } from "../../utils/og";

export const GET: APIRoute = async () => {
    const posts = await getBlogPosts();
    const series = getSeries(posts);
    const postLabel = posts.length === 1 ? "1 post" : `${posts.length} posts`;
    const seriesLabel =
        series.length > 0
            ? series.length === 1
                ? "1 series"
                : `${series.length} series`
            : null;

    const png = await renderOgCard({
        title: "Blog",
        subtitle: "Notes on papers, methods, systems, and the things I got wrong.",
        meta: [site.wordmark, postLabel, seriesLabel].filter(Boolean).join(" · "),
        pathname: "/blog",
    });

    return new Response(new Uint8Array(png), {
        headers: { "Content-Type": "image/png" },
    });
};
