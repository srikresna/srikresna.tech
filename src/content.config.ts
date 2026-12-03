import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

/**
 * Everything this site publishes lives in the repository under src/content/.
 * There is no external vault and no export step: a book, a project or a post is
 * one Markdown file, and its frontmatter is checked by the schema below — so a
 * malformed entry fails the build instead of rendering a broken row.
 */

const books = defineCollection({
    loader: glob({ pattern: "**/*.md", base: "./src/content/books" }),
    schema: ({ image }) =>
        z.object({
            title: z.string(),
            authors: z.array(z.string()).default([]),
            /**
             * Where the book stands. `finished` needs a date, because the
             * date is what puts it in a year row on the shelf; `reading`
             * lays the book flat at the end of the current year instead.
             */
            status: z
                .enum(["finished", "reading"])
                .default("finished"),
            /** ISO date. Only read for finished books. */
            finished: z.string().optional(),
            rating: z.number().min(0).max(5).optional(),
            favourite: z.boolean().optional(),
            pages: z.number().optional(),
            cover: image().optional(),
            /**
             * Spine colours. Both optional: utils/books.ts derives a readable
             * pair when either is missing, and re-derives the text colour when
             * the two drift too close in lightness.
             */
            spineColor: z.string().optional(),
            textColor: z.string().optional(),
            blogSlug: z.string().optional(),
        }),
});

const projects = defineCollection({
    loader: glob({ pattern: "**/*.md", base: "./src/content/projects" }),
    schema: z.object({
        title: z.string(),
        description: z.string(),
        year: z.string(),
        order: z.number().optional().default(0),
        tags: z.array(z.string()).optional(),
        externalUrl: z.string().optional(),
        featured: z.boolean().optional().default(false),
        draft: z.boolean().optional().default(false),
    }),
});

const blog = defineCollection({
    loader: glob({ pattern: "**/*.md", base: "./src/content/blog" }),
    schema: ({ image }) =>
        z.object({
            title: z.string(),
            subtitle: z.string().optional(),
            image: image().optional(),
            description: z.string().optional(),
            date: z.date(),
            /**
             * Escape hatch for a hand-made link preview card, as a path under
             * public/ (e.g. "/og/my-post.png"). Left unset — which is the
             * normal case — the card is generated from the post's own title
             * by src/pages/og/blog/[slug].png.ts.
             */
            ogImage: z.string().optional(),
            /** Opt-in authorship note for posts written with AI assistance. */
            aiDisclosure: z.boolean().optional(),
            /**
             * Posts that belong together, in reading order. `series` is the
             * display name and `seriesOrder` the position in it; a post with
             * neither is standalone. The pair is what lets a reader land on
             * part 4 from a search and still find part 1.
             */
            series: z.string().optional(),
            seriesOrder: z.number().optional(),
            featuredNote: z.string().optional(),
        }),
});

export const collections = {
    books,
    projects,
    blog,
};
