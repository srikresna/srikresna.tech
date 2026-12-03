import type { APIRoute } from "astro";
import { site } from "../../data/site";
import { renderOgCard } from "../../utils/og";

export const GET: APIRoute = async () => {
    const png = await renderOgCard({
        title: "Guestbook",
        subtitle: "Draw a quick sketch, leave a note, and pin a card to the desk.",
        meta: `${site.wordmark} · Polaroid wall`,
        pathname: "/guestbook",
    });

    return new Response(new Uint8Array(png), {
        headers: { "Content-Type": "image/png" },
    });
};
