import type { APIRoute, GetStaticPaths } from "astro";
import { getBlogPosts, getSeries, type SeriesGroup } from "../../../../utils/blog";
import { renderOgCard } from "../../../../utils/og";

export const getStaticPaths: GetStaticPaths = async () => {
    const series = getSeries(await getBlogPosts());
    return series.map((group) => ({
        params: { series: group.slug },
        props: { group },
    }));
};

export const GET: APIRoute = async ({ props }) => {
    const { group } = props as { group: SeriesGroup };
    const count = group.posts.length;
    const parts = count === 1 ? "1 part" : `${count} parts`;
    const firstTitle = group.posts[0]?.data.title;

    const png = await renderOgCard({
        title: group.name,
        subtitle: firstTitle ? `Starts with ${firstTitle}` : undefined,
        meta: `Blog series · ${parts} · read in order`,
        pathname: `/blog/series/${group.slug}`,
    });

    return new Response(new Uint8Array(png), {
        headers: { "Content-Type": "image/png" },
    });
};
