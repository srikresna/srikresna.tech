import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";
import type { APIContext } from "astro";
import { site } from "../data/site";

export async function GET(context: APIContext) {
    const posts = (await getCollection("blog")).sort(
        (a, b) => b.data.date.getTime() - a.data.date.getTime(),
    );

    const origin = context.site ?? new URL(site.url);
    const self = new URL("blog-rss.xml", origin).href;

    const items = await Promise.all(
        posts.map(async (post) => {
            const html = DOMPurify.sanitize(
                await marked.parse(post.body ?? ""),
            );

            return {
                title: post.data.title,
                pubDate: post.data.date,
                description: post.data.description || "",
                link: `/blog/${post.id}/`,
                /*
                 * Markdown writes links site-relative (`/blog/other-post`),
                 * which is right for pages and wrong for a feed: a reader
                 * resolves them against its own origin, so every internal link
                 * would point at the reader's host. Rewritten here, at
                 * serialisation, so the stored Markdown stays portable.
                 */
                content: html.replace(
                    /(\s(?:href|src))="(\/(?!\/)[^"]*)"/g,
                    (_, attribute: string, path: string) =>
                        `${attribute}="${new URL(path, origin.href).href}"`,
                ),
                /* Feeds are read by software that shows the author and the
                   series a post belongs to; both are already in the file. */
                author: `${site.email} (${site.name})`,
                categories: post.data.series ? [post.data.series] : undefined,
            };
        }),
    );

    return rss({
        title: `${site.wordmark} — Blog`,
        description: `Notes from ${site.name}: papers, methods, systems and the things that did not work.`,
        site: origin,
        xmlns: { atom: "http://www.w3.org/2005/Atom" },
        items,
        customData: `<language>en</language>
<managingEditor>${site.email} (${site.name})</managingEditor>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
<atom:link href="${self}" rel="self" type="application/rss+xml" />`,
    });
}
