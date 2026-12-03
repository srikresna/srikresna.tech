function attachCopyButtons() {
    if (!navigator.clipboard?.writeText) return;

    for (const pre of document.querySelectorAll<HTMLPreElement>(
        ".blog-prose pre",
    )) {
        if (pre.parentElement?.classList.contains("code-block")) continue;

        const wrapper = document.createElement("div");
        wrapper.className = "code-block";
        pre.parentNode?.insertBefore(wrapper, pre);
        wrapper.appendChild(pre);

        const button = document.createElement("button");
        button.type = "button";
        button.className = "code-copy";
        button.textContent = "Copy";
        button.setAttribute("aria-label", "Copy code to clipboard");

        let resetTimer: number | undefined;

        button.addEventListener("click", async () => {
            const text =
                pre.querySelector("code")?.textContent ??
                pre.textContent ??
                "";
            try {
                await navigator.clipboard.writeText(text);
            } catch {
                return;
            }

            button.textContent = "Copied";
            button.dataset.copied = "true";
            if (resetTimer !== undefined) window.clearTimeout(resetTimer);
            resetTimer = window.setTimeout(() => {
                button.textContent = "Copy";
                delete button.dataset.copied;
            }, 1500);
        });

        wrapper.appendChild(button);
    }
}

attachCopyButtons();
document.addEventListener("astro:page-load", attachCopyButtons);
