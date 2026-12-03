function initProgressiveBlurFade(): void {
    const targets = Array.from(
        document.querySelectorAll<HTMLElement>("[data-progressive-blur-fade]"),
    );
    if (targets.length === 0) return;

    let queued = false;

    const update = () => {
        queued = false;
        const remaining =
            document.documentElement.scrollHeight -
            (window.scrollY + window.innerHeight);
        const hidden = remaining <= 96;
        for (const el of targets) {
            el.dataset.hidden = hidden ? "true" : "false";
        }
    };

    const schedule = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(update);
    };

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    update();
}

initProgressiveBlurFade();
document.addEventListener("astro:page-load", initProgressiveBlurFade);
