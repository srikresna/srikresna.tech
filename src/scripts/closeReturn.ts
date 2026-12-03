/*
 * The X on a detail page should undo the step that got here, not jump to the
 * section. A visitor who arrived from the projects list halfway down wants
 * that scroll position back; one who opened the URL cold has nothing to go
 * back to and needs the plain link.
 *
 * The answer is per history entry and lives in history.state, so a reload or
 * a back/forward keeps it and a fresh entry never inherits a stale one.
 */

const FLAG = "closeReturn";

/** Marks the current entry: may the close button step back? */
function markCloseReturn(): void {
    if (typeof history.state?.[FLAG] === "boolean") return;

    let canReturn = false;
    if (document.referrer && history.length > 1) {
        try {
            const from = new URL(document.referrer);
            canReturn =
                from.origin === location.origin &&
                from.pathname !== location.pathname;
        } catch {
            canReturn = false;
        }
    }

    history.replaceState({ ...history.state, [FLAG]: canReturn }, "");
}

/**
 * Wires every `[data-close-return]` on the page to step back instead of
 * following its href. Modified clicks and middle clicks keep the href, since
 * the visitor asked for the link, not for a step back.
 */
export function initCloseReturn(): void {
    markCloseReturn();

    document.addEventListener("click", (event) => {
        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (!target.closest("[data-close-return]")) return;
        if (!history.state?.[FLAG]) return;

        event.preventDefault();
        history.back();
    });
}
