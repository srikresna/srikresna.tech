import { getCollection, type CollectionEntry } from "astro:content";
import type { MarkdownHeading } from "astro";

type BlogPost = CollectionEntry<"blog">;

/**
 * The headings worth listing in a table of contents: h2 + h3, minus the
 * label GFM generates for the footnotes block. Shared so the page and the
 * component can't disagree about whether a post has a contents list.
 */
export function getTocHeadings(headings: MarkdownHeading[]): MarkdownHeading[] {
    return headings.filter(
        (h) => (h.depth === 2 || h.depth === 3) && h.slug !== "footnote-label",
    );
}

/** All blog posts, newest first. */
export async function getBlogPosts(): Promise<BlogPost[]> {
    return (await getCollection("blog")).sort(
        (a, b) => b.data.date.getTime() - a.data.date.getTime(),
    );
}

/** URL-safe slug for a series name, e.g. "How JS works" → "how-js-works". */
function seriesSlug(series: string): string {
    return series
        .toLowerCase()
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "");
}

/**
 * The posts of one series, in reading order. `seriesOrder` is the author's
 * intent; the date breaks ties so a series whose parts share an order still
 * lands in a stable sequence rather than whatever the loader returned.
 */
export function sortSeries(posts: BlogPost[]): BlogPost[] {
    return [...posts].sort(
        (a, b) =>
            (a.data.seriesOrder ?? 0) - (b.data.seriesOrder ?? 0) ||
            a.data.date.getTime() - b.data.date.getTime(),
    );
}

export interface SeriesGroup {
    name: string;
    slug: string;
    /** In reading order, not newest first. */
    posts: BlogPost[];
    /** Newest post in the series. Orders the index and dates its row. */
    updated: Date;
}

/**
 * Every series present, ordered by the newest post in it, so the series being
 * written now sits at the top of the index. Posts without a series are not
 * included.
 */
export function getSeries(posts: BlogPost[]): SeriesGroup[] {
    const groups = new Map<string, BlogPost[]>();
    for (const post of posts) {
        if (!post.data.series) continue;
        const list = groups.get(post.data.series) ?? [];
        list.push(post);
        groups.set(post.data.series, list);
    }

    return [...groups.entries()]
        .map(([name, list]) => ({
            name,
            slug: seriesSlug(name),
            posts: sortSeries(list),
            updated: new Date(
                Math.max(...list.map((p) => p.data.date.getTime())),
            ),
        }))
        .sort((a, b) => b.updated.getTime() - a.updated.getTime());
}

