import type { ImageMetadata } from "astro";
import { getCollection } from "astro:content";
const PREVIEW_LIMIT = 3;

type FolderPreview = {
    title: string;
    image?: ImageMetadata | null;
};

type HomeFolder = {
    label: string;
    href: string;
    kind: "books";
    items: FolderPreview[];
};

function timestamp(value?: string | null): number {
    const time = Date.parse(value ?? "");
    return Number.isFinite(time) ? time : 0;
}

/** Build-time previews, using the same content sources as the destination pages. */
export async function getHomeFolders(): Promise<HomeFolder[]> {
    const books = await getCollection("books");

    return [
        {
            label: "Books",
            href: "/books",
            kind: "books",
            // Currently reading first, then most recently finished.
            items: books
                .toSorted((a, b) =>
                    Number(b.data.status === "reading") -
                        Number(a.data.status === "reading") ||
                    timestamp(b.data.finished) - timestamp(a.data.finished) ||
                    a.id.localeCompare(b.id),
                )
                .slice(0, PREVIEW_LIMIT)
                .map(({ data }) => ({
                    title: data.title,
                    image: data.cover ?? null,
                })),
        },
    ];
}
