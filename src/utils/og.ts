/**
 * The per-page link preview card, drawn at build time.
 *
 * Same composition as the hand-drawn public/opengraph.png it sits next to —
 * mark top-left, a bottom-anchored block of type — only with the page's own
 * words in it. Satori lays the card out as flexbox and hands back SVG with the
 * glyphs already outlined (`embedFont`, its default), so sharp can rasterize
 * it without a single font installed on the build host.
 *
 * Only the sans is loaded. The site card sets its second line in Fira Mono, but
 * the mono ships as woff2 and satori reads ttf/otf/woff, so the meta line is
 * set in the sans and separated by weight and colour instead. The two TTFs
 * here are static instances cut from the variable font the site serves, so the
 * card and the page use the same typeface.
 */
import fs from "node:fs/promises";
import path from "node:path";
import satori from "satori";
import sharp from "sharp";
import { getPaper } from "./paper";
import * as palette from "../data/palette";

/** The size every scraper is told to expect in Layout.astro. */
const WIDTH = 1200;
const HEIGHT = 630;

/** Matches the optical margin of the hand-drawn card. */
const PADDING = 72;

/**
 * The title's measure, narrower than the 1056px the padding leaves — a title
 * set edge to edge reads as a banner rather than as a line of type, and the
 * card has height to spare for the extra line. Only the title is held to it;
 * the meta and subtitle lines are short enough to keep the full width.
 */
const TITLE_WIDTH = 860;

const INK = palette.INK;
/** --color-ink-muted, written out: satori takes rgba(), not an eight-digit hex. */
const INK_MUTED = palette.INK_MUTED_RGBA;

/*
  Build-only font files, outside public/: satori needs static TTF instances and
  the browser needs woff2, so the TTFs must not be published. Keeping them in
  public/fonts would have shipped ~75 KB nobody downloads.
*/
const FONT_DIR = path.join(process.cwd(), "assets", "fonts");

/*
  Loaded once per build rather than once per card — every blog post renders in
  the same process, and the two files are ~50 KB each.
*/
let fonts: Promise<Awaited<ReturnType<typeof loadFonts>>> | null = null;

async function loadFonts() {
    const [regular, bold] = await Promise.all([
        fs.readFile(path.join(FONT_DIR, "instrument-sans-400.ttf")),
        fs.readFile(path.join(FONT_DIR, "instrument-sans-700.ttf")),
    ]);

    /*
      satori hands the buffer to opentype.js, which needs a plain sfnt — a woff
      wrapper fails its parse. The files in public/fonts are already static
      instances, so nothing is converted here; this is only the guard that says
      so, because the failure mode is a build crash with no hint.
     */
    for (const [label, buffer] of [
        ["instrument-sans-400.ttf", regular],
        ["instrument-sans-700.ttf", bold],
    ] as const) {
        if (buffer.subarray(0, 4).toString("latin1") === "wOFF") {
            throw new Error(`${label} is a woff container; satori needs bare TTF`);
        }
    }
    return [
        {
            name: "Instrument Sans",
            data: regular,
            weight: 400 as const,
            style: "normal" as const,
        },
        {
            name: "Instrument Sans",
            data: bold,
            weight: 700 as const,
            style: "normal" as const,
        },
    ];
}

/**
 * The mark, as an <img>: satori renders SVG data URIs but not inline <svg>
 * children. Same geometry as components/Mark.astro, with the badge's own
 * colours kept — it is a badge, and it holds its identity against every paper
 * stock the card can be printed on.
 */
function markDataUri(): string {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 42" fill="none">
<rect width="42" height="42" rx="21" fill="#EBE9E9"/>
<rect x="1" y="1" width="40" height="40" rx="20" fill="#FAFAFA"/>
<path fill="#414141" d="M19.2273 34.5455V13.9091C19.2273 12.6591 19.5568 11.75 20.2159 11.1818C20.875 10.6061 21.8182 10.3182 23.0455 10.3182C24.4697 10.3182 25.7652 10.7045 26.9318 11.4773C28.1061 12.2424 29.0379 13.2917 29.7273 14.625C30.4242 15.9508 30.7727 17.4545 30.7727 19.1364C30.7727 20.3409 30.5871 21.4924 30.2159 22.5909C29.8447 23.6894 29.2576 24.6705 28.4545 25.5341C27.6515 26.3977 26.5985 27.0795 25.2955 27.5795C23.9924 28.072 22.4091 28.3182 20.5455 28.3182C18.7273 28.3182 17.1856 28.0682 15.9205 27.5682C14.6629 27.0606 13.6439 26.3674 12.8636 25.4886C12.0833 24.6098 11.5152 23.5947 11.1591 22.4432C10.8106 21.2917 10.6364 20.0682 10.6364 18.7727C10.6364 17.5758 10.7803 16.4508 11.0682 15.3977C11.3636 14.3371 11.803 13.3788 12.3864 12.5227C12.9773 11.6591 13.7121 10.9242 14.5909 10.3182L16.1818 12.3636C15.5758 12.9091 15.0644 13.5 14.6477 14.1364C14.2386 14.7727 13.9205 15.4735 13.6932 16.2386C13.4735 17.0038 13.3485 17.8485 13.3182 18.7727C13.3182 19.9697 13.5644 21.1061 14.0568 22.1818C14.5568 23.2576 15.3371 24.1326 16.3977 24.8068C17.4659 25.4811 18.8485 25.8182 20.5455 25.8182C22.303 25.8182 23.7348 25.4924 24.8409 24.8409C25.9545 24.1894 26.7727 23.3523 27.2955 22.3295C27.8258 21.3068 28.0909 20.2424 28.0909 19.1364C28.0606 17.9848 27.8409 16.9242 27.4318 15.9545C27.0227 14.9773 26.447 14.197 25.7045 13.6136C24.9621 13.0227 24.0758 12.7273 23.0455 12.7273C22.6591 12.7273 22.3712 12.8371 22.1818 13.0568C22 13.2689 21.9091 13.5227 21.9091 13.8182V34.5455H19.2273Z"/>
</svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Satori takes a React element shape; this is the whole of it we need. */
const h = (
    type: string,
    style: Record<string, unknown>,
    children?: unknown,
) => ({ type, props: { style, children } });

/**
 * Cut long text rather than clamping lines in CSS: satori's line clamp needs
 * the text measured twice, and a card only has room for so many words anyway.
 */
function clamp(text: string, max: number): string {
    if (text.length <= max) return text;
    return `${text.slice(0, max - 1).replace(/[\s,;:–—-]+$/, "")}…`;
}

interface OgCard {
    title: string;
    /** The line under the title. Usually the post's subtitle. */
    subtitle?: string;
    /** The small line above it — section, date, category. */
    meta?: string;
    /** The page the card stands for; decides which paper stock it prints on. */
    pathname: string;
}

export async function renderOgCard({
    title,
    subtitle,
    meta,
    pathname,
}: OgCard): Promise<Buffer> {
    const paper = getPaper(pathname);
    const clampedTitle = clamp(title, 90);

    /*
      Three steps rather than a formula: the card holds three comfortable lines
      at 68px, and dropping a step is what keeps a long title from touching the
      mark above it.
    */
    const titleSize =
        clampedTitle.length <= 34 ? 76 : clampedTitle.length <= 64 ? 68 : 56;

    const card = h(
        "div",
        {
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: WIDTH,
            height: HEIGHT,
            padding: PADDING,
            backgroundColor: paper.hex,
            color: INK,
            fontFamily: "Instrument Sans",
        },
        [
            {
                type: "img",
                props: {
                    src: markDataUri(),
                    width: 74,
                    height: 74,
                    style: { width: 74, height: 74 },
                },
            },
            h("div", { display: "flex", flexDirection: "column" }, [
                meta &&
                    h(
                        "div",
                        {
                            fontSize: 26,
                            color: INK_MUTED,
                            marginBottom: 20,
                            letterSpacing: "0.01em",
                        },
                        clamp(meta, 76),
                    ),
                h(
                    "div",
                    {
                        fontSize: titleSize,
                        fontWeight: 700,
                        lineHeight: 1.1,
                        letterSpacing: "-0.02em",
                        maxWidth: TITLE_WIDTH,
                    },
                    clampedTitle,
                ),
                subtitle &&
                    h(
                        "div",
                        {
                            fontSize: 32,
                            color: INK_MUTED,
                            lineHeight: 1.3,
                            marginTop: 18,
                        },
                        clamp(subtitle, 80),
                    ),
            ].filter(Boolean)),
        ],
    );

    const svg = await satori(card as never, {
        width: WIDTH,
        height: HEIGHT,
        fonts: await (fonts ??= loadFonts()),
    });

    return await sharp(Buffer.from(svg)).png().toBuffer();
}
