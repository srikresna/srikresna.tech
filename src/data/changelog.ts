/**
 * A version history of this website, newest first. Each release is a small
 * milestone — a new section, a rebuild, a bit of polish. Major versions
 * (x.0.0) get a filled badge; everything else stays quiet.
 *
 * `body` is plain text; `bodyHtml` is used for the few entries that need an
 * inline link. Dates are ISO strings, rendered via `timeSince` at build time.
 *
 * Shared between the changelog page and the materials page's version line —
 * this is the single source of truth, so keep it newest-first.
 */
interface Entry {
    version: string;
    title: string;
    date: string;
    body?: string;
    bodyHtml?: string;
}

export const changelog: Entry[] = [
    {
        version: "1.0.0",
        title: "A place to keep things",
        date: "2026-11-18",
        body: "Work, projects, writing and a shelf of books, all in one place and all in the repository. Built on Astro, so the pages ship as HTML and the only JavaScript is the handful of interactions that earn it.",
    },
];
