/**
 * The two values CSS cannot read from a module, written once for the places
 * that need a literal: the OG card (satori takes hex/rgba, not var()), the
 * derived paper maths, and the book-spine fallbacks.
 *
 * The stylesheet keeps its own copy in theme/colors.css — a custom property
 * can't be imported — so these two move together.
 */
export const INK = "#12161b";

/** --color-ink-muted, spelled for satori, which takes rgba() not #rrggbbaa. */
export const INK_MUTED_RGBA = "rgba(18, 22, 27, 0.7)";

/** The blank stock, for a <body> that renders without Layout's inline tint. */
export const PAPER = "#eef1f2";
