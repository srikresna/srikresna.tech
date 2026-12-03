/**
 * The single source of identity for the site.
 *
 * Every place that names the owner, the domain, or a contact handle reads from
 * here: layouts, structured data, the footer, the RSS feeds, the wordmark.
 * Changing who this site belongs to should be a change to this file, not a
 * hunt through titles.
 *
 * `url` is the one value that cannot be derived. It feeds the canonical link,
 * og:image, the sitemap and every RSS item, so it has to be the real production
 * origin before the site is deployed.
 */
export const site = {
    /** Full name, as it appears in titles and structured data. */
    name: "Sri Kresna Maha Dewa",
    /** What the wordmark reads. Short, lowercase, one word. */
    wordmark: "srikresna",
    /** Production origin, no trailing slash. */
    url: "https://srikresna.tech",

    /** One line, used where the full name would be too much. */
    role: "Data scientist and AI engineer",
    /** Where, and how. Written the way it should read on the page. */
    location: "Indonesia · remote",

    /** Titles read "<page> — <name>"; this is the dash and the name. */
    titleSuffix: "— Sri Kresna Maha Dewa",
    description:
        "Sri Kresna Maha Dewa — data scientist and AI engineer working across machine learning, LLM systems and the software that carries them. My own little space on the internet.",

    /**
     * Areas claimed in structured data, in the order they are worked in. This
     * is what `knowsAbout` publishes, so it should stay a description of
     * practice rather than a wish list.
     */
    knowsAbout: [
        "Data science",
        "Machine learning",
        "Machine learning engineering",
        "MLOps",
        "LLM systems",
        "AI agents",
        "Time-series forecasting",
        "Anomaly detection",
        "Fullstack engineering",
    ],

    email: "srikresna.professional@gmail.com",
    github: "srikresna",
    linkedin: "sri-kresna-maha-dewa",
} as const;
