const SVG_NS = "http://www.w3.org/2000/svg";
const STAR_PATH =
    "M9.82531 0.843845C10.0553 0.215178 10.9446 0.215178 11.1746 0.843845L11.8618 2.72026C12.4006 4.19229 12.3916 6.39157 13.5 7.5C14.6084 8.60843 16.8077 8.59935 18.2797 9.13822L20.1561 9.82534C20.7858 10.0553 20.7858 10.9447 20.1561 11.1747L18.2797 11.8618C16.8077 12.4007 14.6084 12.3916 13.5 13.5C12.3916 14.6084 12.4006 16.8077 11.8618 18.2798L11.1746 20.1562C10.9446 20.7858 10.0553 20.7858 9.82531 20.1562L9.13819 18.2798C8.59932 16.8077 8.60843 14.6084 7.5 13.5C6.39157 12.3916 4.19225 12.4007 2.72023 11.8618L0.843814 11.1747C0.215148 10.9447 0.215148 10.0553 0.843814 9.82534L2.72023 9.13822C4.19225 8.59935 6.39157 8.60843 7.5 7.5C8.60843 6.39157 8.59932 4.19229 9.13819 2.72026L9.82531 0.843845Z";

function randomizeStar(
    svg: SVGSVGElement,
    path: SVGPathElement,
    firstColor: string,
    secondColor: string,
    duration: number,
    initial: boolean,
): void {
    const x = `${(Math.random() * 100).toFixed(2)}%`;
    const y = `${(Math.random() * 100).toFixed(2)}%`;
    const scale = (Math.random() * 0.85 + 0.35).toFixed(2);
    const color = Math.random() > 0.5 ? firstColor : secondColor;
    const cycle = (duration + Math.random() * 0.6).toFixed(2);

    svg.style.left = x;
    svg.style.top = y;
    svg.style.setProperty("--sparkle-scale", scale);
    svg.style.setProperty("--sparkle-duration", `${cycle}s`);
    if (initial) {
        svg.style.setProperty(
            "--sparkle-delay",
            `${(Math.random() * 1.8).toFixed(2)}s`,
        );
    }
    path.setAttribute("fill", color);
}

function createStar(
    size: number,
    firstColor: string,
    secondColor: string,
    duration: number,
): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 21 21");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.classList.add("sparkle-star");

    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", STAR_PATH);
    svg.appendChild(path);

    randomizeStar(svg, path, firstColor, secondColor, duration, true);

    let remaining = Math.floor(Math.random() * 3) + 1;
    svg.addEventListener("animationiteration", () => {
        remaining -= 1;
        if (remaining <= 0) {
            remaining = Math.floor(Math.random() * 3) + 1;
            randomizeStar(svg, path, firstColor, secondColor, duration, false);
        }
    });

    return svg;
}

function initSparklesText(): void {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    document.querySelectorAll<HTMLElement>("[data-sparkles-root]").forEach((root) => {
        if (root.dataset.initialized === "true") return;
        root.dataset.initialized = "true";

        const layer = root.querySelector<HTMLElement>("[data-sparkles-layer]");
        if (!layer) return;

        const count = Math.max(1, Number(root.dataset.sparklesCount) || 10);
        const size = Math.max(6, Number(root.dataset.sparklesSize) || 21);
        const duration = Math.max(0.3, Number(root.dataset.sparklesDuration) || 0.8);
        const firstColor = root.dataset.sparklesFirst || "#9E7AFF";
        const secondColor = root.dataset.sparklesSecond || "#FE8BBB";

        const fragment = document.createDocumentFragment();
        for (let i = 0; i < count; i += 1) {
            fragment.appendChild(createStar(size, firstColor, secondColor, duration));
        }
        layer.appendChild(fragment);
    });
}

initSparklesText();
document.addEventListener("astro:page-load", initSparklesText);
