import type { GuestbookEntry } from "../../utils/guestbook";

export type ToolId = "pen" | "marker" | "brush" | "eraser";

export interface StrokePoint {
    x: number;
    y: number;
}

export interface Stroke {
    tool: ToolId;
    color: string;
    size: number;
    points: StrokePoint[];
}

export const PAPER_BG = "#faf9f5";
export const CANVAS_W = 480;
export const CANVAS_H = 360;
export const SIZE_STEPS = [2.2, 4.2, 7.2, 11.5] as const;

export const HOST_CARD: GuestbookEntry = {
    id: "host-welcome",
    author: "kresna",
    message: "hey! grab a pen & doodle something on my desk",
    drawing: "",
    x: 6,
    y: 7,
    rotation: -4.2,
    createdAt: "2026-11-22T00:00:00.000Z",
};

export const HOST_SVG_DATA_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" fill="none">
<rect width="480" height="360" fill="#faf9f5"/>
<path d="M112 248c74-14 166-16 250-4" stroke="#c7923e" stroke-width="18" stroke-linecap="round" opacity="0.28"/>
<circle cx="174" cy="148" r="46" stroke="#12161b" stroke-width="4.5" stroke-linecap="round"/>
<circle cx="158" cy="138" r="4.5" fill="#12161b"/>
<circle cx="190" cy="138" r="4.5" fill="#12161b"/>
<path d="M156 160c10 14 26 14 36 0" stroke="#12161b" stroke-width="4.5" stroke-linecap="round"/>
<path d="M260 114v74M260 150c12-12 28-12 34 0v38" stroke="#4c638c" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M320 146v42M320 122v2" stroke="#4c638c" stroke-width="5.5" stroke-linecap="round"/>
<path d="M348 116v52M348 186v2" stroke="#b95046" stroke-width="5.5" stroke-linecap="round"/>
<path d="M94 94l8 16 17 2-12 12 3 17-16-8-15 8 3-17-12-12 17-2 7-16z" stroke="#5a7a56" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M366 226c14-14 32-12 38 4" stroke="#74568c" stroke-width="4" stroke-linecap="round"/>
<circle cx="386" cy="244" r="3.5" fill="#74568c"/>
</svg>`,
)}`;

export function getStrokeWidth(tool: ToolId, baseSize: number): number {
    if (tool === "pen") return baseSize * 0.8;
    if (tool === "marker") return baseSize * 1.85;
    if (tool === "brush") return baseSize * 3.8;
    return baseSize * 3.2;
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
    if (stroke.points.length === 0) return;

    ctx.save();
    ctx.lineCap = stroke.tool === "marker" ? "square" : "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = getStrokeWidth(stroke.tool, stroke.size);
    ctx.strokeStyle = stroke.tool === "eraser" ? PAPER_BG : stroke.color;
    ctx.fillStyle = stroke.tool === "eraser" ? PAPER_BG : stroke.color;
    ctx.globalAlpha = stroke.tool === "brush" ? 0.34 : 1;

    const pts = stroke.points;
    if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i += 1) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
}

export function exportStrokesToDataUrl(strokes: readonly Stroke[]): string {
    const offscreen = document.createElement("canvas");
    offscreen.width = CANVAS_W;
    offscreen.height = CANVAS_H;
    const octx = offscreen.getContext("2d");
    if (!octx) return "";
    octx.fillStyle = PAPER_BG;
    octx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    for (const stroke of strokes) {
        drawStroke(octx, stroke);
    }
    const webp = offscreen.toDataURL("image/webp", 0.86);
    if (webp.startsWith("data:image/webp;base64,")) {
        return webp;
    }
    return offscreen.toDataURL("image/png");
}
