import { contactChannels } from "../data/links";
import { site } from "../data/site";

const SITE_URL = site.url;
const PERSON_ID = `${SITE_URL}/#person`;
const WEBSITE_ID = `${SITE_URL}/#website`;

export const personSchema = {
    "@type": "Person",
    "@id": PERSON_ID,
    name: site.name,
    url: SITE_URL,
    image: `${SITE_URL}/opengraph.png`,
    jobTitle: site.role,
    knowsAbout: [...site.knowsAbout],
    email: `mailto:${site.email}`,
    address: {
        "@type": "PostalAddress",
        addressLocality: "Indonesia",
        addressCountry: "ID",
    },
    sameAs: contactChannels
        .filter((link) => link.href.startsWith("https://"))
        .map((link) => link.href),
};

export const websiteSchema = {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: site.wordmark,
    url: SITE_URL,
    description: site.description,
    author: { "@id": PERSON_ID },
    inLanguage: "en",
};

export function graphSchema(items: unknown[]) {
    return {
        "@context": "https://schema.org",
        "@graph": items,
    };
}

export function profilePageSchema(url: string, description: string) {
    return {
        "@type": "ProfilePage",
        "@id": `${url}#profile`,
        url,
        name: `${site.role} — ${site.name}`,
        description,
        about: { "@id": PERSON_ID },
        mainEntity: { "@id": PERSON_ID },
        isPartOf: { "@id": WEBSITE_ID },
        inLanguage: "en",
    };
}

export function blogPostingSchema({
    url,
    title,
    description,
    image,
    datePublished,
    keywords,
}: {
    url: string;
    title: string;
    description?: string;
    image: string;
    datePublished: Date;
    keywords?: string[];
}) {
    return {
        "@type": "BlogPosting",
        "@id": `${url}#article`,
        url,
        headline: title,
        description,
        image,
        datePublished: datePublished.toISOString(),
        dateModified: datePublished.toISOString(),
        author: { "@id": PERSON_ID },
        publisher: { "@id": PERSON_ID },
        isPartOf: { "@id": WEBSITE_ID },
        mainEntityOfPage: url,
        keywords,
        inLanguage: "en",
    };
}

export function creativeWorkSchema({
    url,
    title,
    description,
    keywords,
    dateCreated,
}: {
    url: string;
    title: string;
    description: string;
    keywords?: string[];
    dateCreated?: string;
}) {
    return {
        "@type": "CreativeWork",
        "@id": `${url}#creative-work`,
        url,
        name: title,
        description,
        creator: { "@id": PERSON_ID },
        author: { "@id": PERSON_ID },
        isPartOf: { "@id": WEBSITE_ID },
        keywords,
        dateCreated,
        inLanguage: "en",
    };
}
