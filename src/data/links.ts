/** Link destinations shared by contact rows, the footer and structured data. */
import { site } from "./site";

interface SiteLink {
    label: string;
    href: string;
    /** Mastodon profile verification. */
    me?: boolean;
}

interface ContactLink extends SiteLink {
    handle: string;
    /** Phosphor icon (Bold weight), as an astro-icon name. */
    icon: string;
}

export const contactLinks: Record<"email" | "github" | "linkedin", ContactLink> = {
    email: {
        label: "Email",
        handle: site.email,
        href: `mailto:${site.email}`,
        icon: "ph:envelope-simple-bold",
    },
    github: {
        label: "GitHub",
        handle: `@${site.github}`,
        href: `https://github.com/${site.github}`,
        icon: "ph:github-logo-bold",
    },
    linkedin: {
        label: "LinkedIn",
        handle: site.name,
        href: `https://www.linkedin.com/in/${site.linkedin}`,
        icon: "ph:linkedin-logo-bold",
    },
};

/** Display order for contact rows and the footer's Elsewhere column. */
export const contactChannels: readonly ContactLink[] = Object.values(contactLinks);

export const siteLinks: readonly SiteLink[] = [
    { label: "Guestbook", href: "/guestbook" },
    { label: "Music", href: "/music" },
    { label: "Changelog", href: "/changelog" },
    { label: "Legal notice", href: "/legal" },
    { label: "Materials", href: "/materials" },
];

export const websiteCarbon = {
    href: "https://www.websitecarbon.com/website/srikresna-tech/",
    grade: "A+",
    grams: "<0.01g CO₂",
} as const;
