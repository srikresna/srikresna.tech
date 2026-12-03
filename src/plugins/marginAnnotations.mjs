/**
 * Margin annotations for prose, as a Sätteri hast plugin.
 *
 *   ==a marked phrase==             the phrase sits on a wash of ink
 *   ==a marked phrase=={{note}}     …and a handwritten note in the margin,
 *                                   bracketed and level with that phrase
 *   {{note}}                        a note alone, anchored where it is written
 *                                   (useful for annotating to the end of a line)
 *
 * The plugin emits plain spans; `styles/markdown.css` keeps the note in the
 * flow under its block, and moves it into the margin from 82rem up, where
 * `scripts/annotations.ts` aligns it to the phrase's own line. Nothing is
 * client-side beyond that alignment, and the note stays in the document for
 * screen readers.
 *
 * Emphasis and links are not parsed inside the markers: the phrase is one run
 * of text, as authored.
 */

/*
  The phrase may not begin or end with whitespace, and neither marker may touch
  another `=`. Both rules exist to leave comparisons alone: prose that says
  `if a == b` must not turn into a highlight of ` b `, and `===` must survive a
  post about JavaScript. A real mark is written tight, `==like this==`.
*/
const PATTERN =
    /(?<![=])==([^=\n]*[^=\s\n])==(?:\{\{([^}\n]+?)\}\})?|\{\{([^}\n]+?)\}\}/g;

/** Text inside these never becomes an annotation. */
const OPAQUE = new Set(["code", "pre", "script", "style", "kbd", "samp"]);

/*
  Headings are flattened instead of annotated. Every heading's `id` and its
  table-of-contents label are derived from the heading's own text content, so
  an annotation there would leak into the anchor and into the contents list.
  The phrase keeps its words, the note is dropped: `## ==a mark=={{note}}`
  renders as `## a mark`, and the id stays `a-mark`.
*/
const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

const span = (className, children) => ({
    type: "element",
    tagName: "span",
    properties: { className: className.split(" ") },
    children,
});

const text = (value) => ({ type: "text", value });

/** Walks up to a parent of one of `tags`, or the root. */
function ancestorTag(node, ctx, tags) {
    let cursor = ctx.parent(node);
    for (let hop = 0; cursor && hop < 32; hop += 1) {
        if (cursor.type === "element" && tags.has(cursor.tagName)) {
            return cursor.tagName;
        }
        cursor = ctx.parent(cursor);
    }
    return null;
}

function annotate(value) {
    const children = [];
    let cursor = 0;
    let found = false;

    for (const match of value.matchAll(PATTERN)) {
        const [raw, marked, note, loose] = match;

        // A marker glued to another `=` is a comparison, not an annotation.
        if (value[match.index - 1] === "=") continue;
        if (value[match.index + raw.length] === "=") continue;
        if (marked === undefined && !loose.trim()) continue;

        found = true;
        if (match.index > cursor) {
            children.push(text(value.slice(cursor, match.index)));
        }
        cursor = match.index + raw.length;

        if (marked !== undefined) {
            const parts = [span("annotation-text", [text(marked)])];
            if (note) parts.push(span("annotation-note", [text(note)]));
            children.push(span("annotation", parts));
        } else {
            // The span is the anchor: an inline element keeps the line box it
            // sits on, and the absolutely positioned note inside it does not
            // enlarge that box, so `scripts/annotations.ts` can read the line
            // the note was written at. A zero-width space here was dropped in
            // serialisation and left the note measuring itself.
            children.push(
                span("annotation annotation-anchor", [
                    span("annotation-note", [text(loose)]),
                ]),
            );
        }
    }

    if (!found) return null;
    if (cursor < value.length) children.push(text(value.slice(cursor)));
    return span("annotated", children);
}

/** The same markers, flattened to their words: what a heading is allowed. */
function flatten(value) {
    return value.replace(PATTERN, (raw, marked, _note, loose) =>
        marked ?? (loose ? "" : raw),
    );
}

/** @returns {import("satteri").HastPluginDefinition} */
export default function marginAnnotations() {
    return {
        name: "margin-annotations",
        text(node, ctx) {
            const value = node.value;
            if (!value.includes("==") && !value.includes("{{")) return;
            if (ancestorTag(node, ctx, OPAQUE)) return;
            if (ancestorTag(node, ctx, HEADINGS)) {
                const flat = flatten(value);
                return flat === value ? undefined : text(flat);
            }
            return annotate(value) ?? undefined;
        },
    };
}
