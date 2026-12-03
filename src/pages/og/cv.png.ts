import type { APIRoute } from "astro";
import { cv } from "../../data/cv";
import { site } from "../../data/site";
import { renderOgCard } from "../../utils/og";

export const GET: APIRoute = async () => {
    const png = await renderOgCard({
        title: `${cv.name} — CV`,
        subtitle: cv.role,
        meta: `${site.wordmark} · ATS Resume`,
        pathname: "/cv",
    });

    return new Response(new Uint8Array(png), {
        headers: { "Content-Type": "image/png" },
    });
};
