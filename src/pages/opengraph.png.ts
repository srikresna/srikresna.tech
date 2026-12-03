/**
 * The site's own link preview card, built with the site rather than drawn by
 * hand. Prerendered, so this is a plain PNG in dist/ — nothing renders an
 * image on request.
 *
 * It lives at /opengraph.png because that is the path Layout.astro and
 * schema.ts fall back to for every page that doesn't bring a card of its own.
 * Being a route rather than a committed binary means the card can never drift
 * from the name, the role or the mark it shows.
 */
import type { APIRoute } from "astro";
import { site } from "../data/site";
import { renderOgCard } from "../utils/og";

export const GET: APIRoute = async () => {
    const png = await renderOgCard({
        title: site.name,
        subtitle: site.role,
        meta: site.location,
        pathname: "/",
    });

    return new Response(new Uint8Array(png), {
        headers: { "Content-Type": "image/png" },
    });
};
