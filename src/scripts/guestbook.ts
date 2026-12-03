import { playSound, preloadSound, stopWritingSound } from "./sound";
import { formatCardDate, type GuestbookEntry } from "../utils/guestbook";
import {
    CANVAS_H,
    CANVAS_W,
    drawStroke,
    exportStrokesToDataUrl,
    getStrokeWidth,
    HOST_CARD,
    HOST_SVG_DATA_URL,
    PAPER_BG,
    SIZE_STEPS,
    type Stroke,
    type StrokePoint,
    type ToolId,
} from "./guestbook/canvas";
import {
    requestDeleteEntry,
    resolveAdminToken,
    writeStoredAdminToken,
} from "./guestbook/admin";

type PillMode = "tools" | "colors" | "size";

function formatCardMeta(entry: GuestbookEntry, isHost: boolean): string {
    if (isHost) return "— kresna";
    const date = formatCardDate(entry.createdAt);
    const hasAuthor = Boolean(entry.author && entry.author !== "anonymous");
    if (hasAuthor && date) return `— ${entry.author} · ${date}`;
    if (hasAuthor) return `— ${entry.author}`;
    return date;
}

function initGuestbook(): void {
    const root = document.querySelector<HTMLElement>("[data-guestbook-root]");
    if (!root || root.dataset.gbBound === "1") return;
    root.dataset.gbBound = "1";

    const board = root.querySelector<HTMLElement>("[data-gb-board]");
    const composer = root.querySelector<HTMLElement>("[data-gb-composer]");
    const canvasWrap = root.querySelector<HTMLElement>("[data-gb-canvas-wrap]");
    const canvas = root.querySelector<HTMLCanvasElement>("[data-gb-canvas]");
    const cursorEl = root.querySelector<HTMLElement>("[data-gb-cursor]");
    const flashEl = root.querySelector<HTMLElement>("[data-gb-flash]");
    const pillEl = root.querySelector<HTMLElement>("[data-gb-pill]");
    const pillViews = root.querySelectorAll<HTMLElement>("[data-gb-pill-view]");
    const miniBtn = root.querySelector<HTMLButtonElement>("[data-gb-mini-btn]");
    const miniIcons = root.querySelectorAll<SVGElement>("[data-gb-mini-icon]");
    const minimizeBtn = root.querySelector<HTMLButtonElement>("[data-gb-minimize]");
    const backButtons = root.querySelectorAll<HTMLButtonElement>("[data-gb-pill-back]");
    const openColorsBtn = root.querySelector<HTMLButtonElement>("[data-gb-open-colors]");
    const openSizeBtn = root.querySelector<HTMLButtonElement>("[data-gb-open-size]");
    const colorRingCore = root.querySelector<HTMLElement>("[data-gb-color-core]");
    const sizeDot = root.querySelector<HTMLElement>("[data-gb-size-dot]");
    const sizeChoices = root.querySelectorAll<HTMLButtonElement>("[data-gb-size-choice]");
    const toolButtons = root.querySelectorAll<HTMLButtonElement>("[data-gb-tool]");
    const swatchButtons = root.querySelectorAll<HTMLButtonElement>("[data-gb-swatch]");
    const colorInput = root.querySelector<HTMLInputElement>("[data-gb-color-input]");
    const undoBtn = root.querySelector<HTMLButtonElement>("[data-gb-undo]");
    const redoBtn = root.querySelector<HTMLButtonElement>("[data-gb-redo]");
    const clearBtn = root.querySelector<HTMLButtonElement>("[data-gb-clear]");
    const form = root.querySelector<HTMLFormElement>("[data-gb-form]");
    const captionInput = root.querySelector<HTMLInputElement>("[data-gb-caption]");
    const honeypotInput = root.querySelector<HTMLInputElement>("[data-gb-website]");
    const submitBtn = root.querySelector<HTMLButtonElement>("[data-gb-submit]");
    const toastEl = root.querySelector<HTMLElement>("[data-gb-toast]");
    const hintEl = root.querySelector<HTMLElement>("[data-gb-canvas-hint]");
    const dialog = root.querySelector<HTMLDialogElement>("[data-gb-dialog]");
    const dialogImg = root.querySelector<HTMLImageElement>("[data-gb-dialog-img]");
    const dialogMessage = root.querySelector<HTMLElement>("[data-gb-dialog-message]");
    const dialogMeta = root.querySelector<HTMLElement>("[data-gb-dialog-meta]");
    const dialogClose = root.querySelector<HTMLButtonElement>("[data-gb-dialog-close]");

    if (!board || !canvas || !canvasWrap || !form || !submitBtn) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    preloadSound("write");
    preloadSound("bookOpen");
    preloadSound("bookClose");

    let entries: GuestbookEntry[] = [];
    let topZ = 20;
    let sessionSnapCount = 0;
    let adminToken = resolveAdminToken();
    root.dataset.admin = adminToken ? "true" : "false";

    let activeTool: ToolId = "pen";
    let activeColor = "#12161b";
    let sizeIdx = 1;
    let pillMode: PillMode = "tools";
    let pillMinimized = false;

    let strokes: Stroke[] = [];
    let redoStack: Stroke[] = [];
    let activeStroke: Stroke | null = null;
    let lastDrawSoundAt = 0;
    let isSubmitting = false;
    let toastTimer: number | null = null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
    ctx.scale(dpr, dpr);

    function showToast(text: string, tone: "error" | "ok" = "ok"): void {
        if (!toastEl) return;
        if (toastTimer) window.clearTimeout(toastTimer);
        toastEl.textContent = text;
        toastEl.dataset.tone = tone;
        toastEl.dataset.visible = "true";
        toastTimer = window.setTimeout(() => {
            toastEl.dataset.visible = "false";
        }, 2800);
    }

    function updateCursorAppearance(): void {
        if (!cursorEl) return;
        const rect = canvas!.getBoundingClientRect();
        const scale = rect.width > 0 ? rect.width / CANVAS_W : 1;
        const strokePx = getStrokeWidth(activeTool, SIZE_STEPS[sizeIdx]) * scale;
        const diameter = Math.max(activeTool === "pen" ? 8 : 12, Math.min(68, strokePx));
        cursorEl.style.setProperty("--csize", `${diameter.toFixed(1)}px`);
        cursorEl.style.setProperty("--ccolor", activeColor);
        cursorEl.dataset.tool = activeTool;
    }

    function syncPillUi(): void {
        if (pillEl) {
            pillEl.dataset.minimized = pillMinimized ? "true" : "false";
            pillEl.dataset.view = pillMode;
        }
        if (miniBtn) {
            miniBtn.dataset.visible = pillMinimized ? "true" : "false";
            miniBtn.tabIndex = pillMinimized ? 0 : -1;
        }
        pillViews.forEach((view) => {
            view.hidden = view.dataset.gbPillView !== pillMode;
        });
        miniIcons.forEach((icon) => {
            const match = icon.dataset.gbMiniIcon === activeTool;
            icon.style.display = match ? "block" : "none";
            icon.querySelectorAll<SVGElement>("[data-tool-color]").forEach((el) => {
                if (activeTool !== "eraser") el.style.fill = activeColor;
            });
        });
    }

    function syncCanvasControls(): void {
        toolButtons.forEach((btn) => {
            const active = btn.dataset.gbTool === activeTool;
            btn.setAttribute("aria-pressed", String(active));
            btn.dataset.active = active ? "true" : "false";
            btn.querySelectorAll<SVGElement>("[data-tool-color]").forEach((el) => {
                if (btn.dataset.gbTool !== "eraser") el.style.fill = activeColor;
            });
        });

        swatchButtons.forEach((btn) => {
            const active = btn.dataset.gbSwatch?.toLowerCase() === activeColor.toLowerCase();
            btn.setAttribute("aria-pressed", String(active));
            btn.dataset.active = active ? "true" : "false";
        });

        if (colorRingCore) colorRingCore.style.backgroundColor = activeColor;
        if (colorInput && colorInput.value.toLowerCase() !== activeColor.toLowerCase()) {
            colorInput.value = activeColor;
        }
        if (sizeDot) {
            const px = [6, 9, 12, 15][sizeIdx];
            sizeDot.style.width = `${px}px`;
            sizeDot.style.height = `${px}px`;
        }
        sizeChoices.forEach((btn) => {
            const selected = Number(btn.dataset.gbSizeChoice) === sizeIdx;
            btn.setAttribute("aria-pressed", String(selected));
            btn.dataset.active = selected ? "true" : "false";
        });

        if (undoBtn) undoBtn.disabled = strokes.length === 0;
        if (redoBtn) redoBtn.disabled = redoStack.length === 0;
        if (clearBtn) clearBtn.disabled = strokes.length === 0;
        if (hintEl) hintEl.hidden = strokes.length > 0 || activeStroke !== null;

        syncPillUi();
        updateCursorAppearance();
    }

    function redrawCanvas(): void {
        ctx!.fillStyle = PAPER_BG;
        ctx!.fillRect(0, 0, CANVAS_W, CANVAS_H);
        for (const stroke of strokes) drawStroke(ctx!, stroke);
        if (activeStroke) drawStroke(ctx!, activeStroke);
        syncCanvasControls();
    }

    function getCanvasPoint(event: PointerEvent): StrokePoint {
        const rect = canvas!.getBoundingClientRect();
        return {
            x: ((event.clientX - rect.left) / rect.width) * CANVAS_W,
            y: ((event.clientY - rect.top) / rect.height) * CANVAS_H,
        };
    }

    function hasVisibleInk(): boolean {
        return strokes.some((s) => s.tool !== "eraser" && s.points.length > 0);
    }

    function openCardDialog(entry: GuestbookEntry, isHost: boolean): void {
        if (!dialog || !dialogImg || !dialogMessage || !dialogMeta) return;
        dialogImg.src = isHost ? HOST_SVG_DATA_URL : entry.drawing;
        dialogImg.alt = entry.message || "Guestbook sketch";
        dialogMessage.textContent = entry.message || "dropped by";
        dialogMeta.textContent = formatCardMeta(entry, isHost);
        dialog.showModal();
        void playSound("bookOpen", { volume: 0.18, playbackRate: 1.15 });
    }

    async function handleAdminDelete(id: string, cardEl: HTMLElement): Promise<void> {
        if (!adminToken) return;
        if (!window.confirm(`Delete card ${id.slice(0, 8)}?`)) return;

        const outcome = await requestDeleteEntry(id, adminToken);
        if (outcome === "unauthorized") {
            adminToken = "";
            writeStoredAdminToken("");
            root!.dataset.admin = "false";
            showToast("invalid admin token.", "error");
            renderBoard();
            return;
        }
        if (outcome === "error") {
            showToast("failed to delete card.", "error");
            return;
        }
        entries = entries.filter((item) => item.id !== id);
        cardEl.remove();
        showToast("card deleted.", "ok");
        void playSound("swipe", { volume: 0.16 });
    }

    function buildCardElement(
        entry: GuestbookEntry,
        isHost: boolean,
        staggerIndex: number,
        isFresh: boolean,
    ): HTMLElement {
        const card = document.createElement("article");
        card.className = "gb-card";
        if (isHost) card.dataset.host = "true";
        card.dataset.cardId = entry.id;
        card.dataset.enter = isFresh ? "snap" : "deal";
        card.style.setProperty("--x", `${entry.x}%`);
        card.style.setProperty("--y", `${entry.y}%`);
        card.style.setProperty("--rot", `${entry.rotation}deg`);
        card.style.setProperty("--deal-delay", `${Math.min(staggerIndex * 45, 450)}ms`);
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", entry.message || "Guestbook Polaroid card");

        const frame = document.createElement("div");
        frame.className = "gb-card-frame";

        const img = document.createElement("img");
        img.src = isHost ? HOST_SVG_DATA_URL : entry.drawing;
        img.alt = entry.message || "Guestbook sketch";
        img.loading = "lazy";
        img.decoding = "async";
        img.draggable = false;
        frame.appendChild(img);

        const chin = document.createElement("div");
        chin.className = "gb-card-chin";

        const note = document.createElement("p");
        note.className = "gb-card-note";
        note.textContent = entry.message || "dropped by";
        chin.appendChild(note);

        const metaText = formatCardMeta(entry, isHost);
        if (metaText) {
            const meta = document.createElement("p");
            meta.className = "gb-card-meta";
            meta.textContent = metaText;
            chin.appendChild(meta);
        }

        card.appendChild(frame);
        card.appendChild(chin);

        if (!isHost && adminToken) {
            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "gb-card-delete";
            delBtn.textContent = "×";
            delBtn.title = `Delete card (${entry.id})`;
            delBtn.setAttribute("aria-label", `Delete card ${entry.id}`);
            delBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
            delBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                void handleAdminDelete(entry.id, card);
            });
            card.appendChild(delBtn);

            const idTag = document.createElement("span");
            idTag.className = "gb-card-id";
            idTag.textContent = entry.id.slice(0, 8);
            idTag.title = entry.id;
            chin.appendChild(idTag);
        }

        let dragging = false;
        let moved = false;
        let startPointerX = 0;
        let startPointerY = 0;
        let startLeftPx = 0;
        let startTopPx = 0;

        card.addEventListener("animationend", (event) => {
            if (event.target === card) delete card.dataset.enter;
        });

        card.addEventListener("pointerdown", (event) => {
            if (event.button !== 0 && event.pointerType === "mouse") return;
            topZ += 1;
            card.style.zIndex = String(topZ);

            dragging = true;
            moved = false;
            startPointerX = event.clientX;
            startPointerY = event.clientY;

            const boardRect = board!.getBoundingClientRect();
            const cardRect = card.getBoundingClientRect();
            startLeftPx = cardRect.left - boardRect.left;
            startTopPx = cardRect.top - boardRect.top;

            card.setPointerCapture(event.pointerId);
            card.dataset.dragging = "true";
            void playSound("bookOpen", { volume: 0.14, playbackRate: 1.24 });
        });

        card.addEventListener("pointermove", (event) => {
            if (!dragging) return;
            const dx = event.clientX - startPointerX;
            const dy = event.clientY - startPointerY;
            if (Math.hypot(dx, dy) > 5) moved = true;

            const boardRect = board!.getBoundingClientRect();
            const cardRect = card.getBoundingClientRect();
            const maxX = Math.max(0, boardRect.width - cardRect.width);
            const maxY = Math.max(0, boardRect.height - cardRect.height);
            const nextLeft = Math.min(maxX, Math.max(0, startLeftPx + dx));
            const nextTop = Math.min(maxY, Math.max(0, startTopPx + dy));

            const pctX = boardRect.width > 0 ? (nextLeft / boardRect.width) * 100 : 0;
            const pctY = boardRect.height > 0 ? (nextTop / boardRect.height) * 100 : 0;
            card.style.setProperty("--x", `${pctX.toFixed(2)}%`);
            card.style.setProperty("--y", `${pctY.toFixed(2)}%`);
        });

        const endDrag = (event: PointerEvent) => {
            if (!dragging) return;
            dragging = false;
            delete card.dataset.dragging;
            if (card.hasPointerCapture(event.pointerId)) {
                card.releasePointerCapture(event.pointerId);
            }
            if (moved) void playSound("tick", { volume: 0.14, playbackRate: 0.92 });
        };

        card.addEventListener("pointerup", endDrag);
        card.addEventListener("pointercancel", endDrag);
        card.addEventListener("dblclick", () => openCardDialog(entry, isHost));
        card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openCardDialog(entry, isHost);
            }
        });

        return card;
    }

    function renderBoard(): void {
        board!.innerHTML = "";
        const hostEl = buildCardElement(HOST_CARD, true, 0, false);
        hostEl.style.zIndex = "1";
        board!.appendChild(hostEl);

        const chronological = [...entries].reverse();
        chronological.forEach((entry, idx) => {
            const el = buildCardElement(entry, false, idx + 1, false);
            el.style.zIndex = String(idx + 2);
            topZ = Math.max(topZ, idx + 3);
            board!.appendChild(el);
        });
    }

    function computeSpotlightSpot(): { x: number; y: number; rotation: number } {
        const boardRect = board!.getBoundingClientRect();
        const composerRect = composer?.getBoundingClientRect();
        const headerEl = document.querySelector<HTMLElement>("[data-site-header]");
        const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 64;
        const cardW = Math.min(248, Math.max(196, window.innerWidth * 0.19));
        const cardH = cardW * 0.75 + 78;

        const fanOffsetsX = [0, -56, 56, -28, 28];
        const fanOffsetsY = [0, 12, -8, -14, 16];
        const fanRots = [-2.6, 3.1, -3.8, 2.1, -1.8];
        const idx = sessionSnapCount % fanOffsetsX.length;
        sessionSnapCount += 1;

        const visibleTop = Math.max(headerBottom + 16, boardRect.top + 12);
        const visibleBottom = composerRect
            ? Math.max(visibleTop + cardH + 12, composerRect.top - 22)
            : window.innerHeight - 24;

        const targetViewportCenterX = window.innerWidth / 2 + fanOffsetsX[idx];
        const targetViewportCenterY =
            visibleTop + (visibleBottom - visibleTop) * 0.48 + fanOffsetsY[idx];

        const maxLeft = Math.max(0, boardRect.width - cardW);
        const maxTop = Math.max(0, boardRect.height - cardH);
        const leftPx = Math.min(
            maxLeft,
            Math.max(0, targetViewportCenterX - boardRect.left - cardW / 2),
        );
        const topPx = Math.min(
            maxTop,
            Math.max(0, targetViewportCenterY - boardRect.top - cardH / 2),
        );

        const x = boardRect.width > 0 ? Math.round((leftPx / boardRect.width) * 1000) / 10 : 40;
        const y = boardRect.height > 0 ? Math.round((topPx / boardRect.height) * 1000) / 10 : 12;
        return { x, y, rotation: fanRots[idx] };
    }

    function snapAndPlaceCard(entry: GuestbookEntry): void {
        void playSound("click", { volume: 0.34, playbackRate: 1.25 });

        if (flashEl) {
            flashEl.classList.remove("is-flashing");
            void flashEl.offsetWidth;
            flashEl.classList.add("is-flashing");
        }

        const spot = computeSpotlightSpot();
        const card = buildCardElement({ ...entry, ...spot }, false, 0, true);
        topZ += 1;
        card.style.zIndex = String(topZ);
        board!.appendChild(card);

        const cardRect = card.getBoundingClientRect();
        const sourceRect = canvasWrap!.getBoundingClientRect();
        const dx =
            sourceRect.left + sourceRect.width / 2 - (cardRect.left + cardRect.width / 2);
        const dy =
            sourceRect.top + sourceRect.height / 2 - (cardRect.top + cardRect.height / 2);

        card.style.setProperty("--from-x", `${dx.toFixed(1)}px`);
        card.style.setProperty("--from-y", `${dy.toFixed(1)}px`);

        window.setTimeout(() => {
            strokes = [];
            redoStack = [];
            if (captionInput) captionInput.value = "";
            redrawCanvas();
        }, 90);

        window.setTimeout(() => {
            void playSound("bookOpen", { volume: 0.24, playbackRate: 0.94 });
        }, 120);

        window.setTimeout(() => {
            void playSound("bookClose", { volume: 0.22, playbackRate: 1.06 });
        }, 720);
    }

    async function loadEntries(): Promise<void> {
        try {
            const res = await fetch("/api/guestbook", { cache: "no-store" });
            if (!res.ok) throw new Error("fetch failed");
            const data = (await res.json()) as { entries?: GuestbookEntry[] };
            entries = Array.isArray(data.entries) ? data.entries : [];
        } catch {
            entries = [];
        }
        renderBoard();
    }

    canvasWrap.addEventListener("pointermove", (event) => {
        if (!cursorEl || event.pointerType === "touch") return;
        const target = event.target;
        const overControls =
            target instanceof Element &&
            Boolean(target.closest("[data-gb-pill], [data-gb-mini-btn]"));
        if (overControls) {
            cursorEl.dataset.visible = "false";
            return;
        }
        const rect = canvasWrap.getBoundingClientRect();
        cursorEl.style.setProperty("--cx", `${event.clientX - rect.left}px`);
        cursorEl.style.setProperty("--cy", `${event.clientY - rect.top}px`);
        updateCursorAppearance();
        cursorEl.dataset.visible = "true";
    });

    canvasWrap.addEventListener("pointerleave", () => {
        if (cursorEl) cursorEl.dataset.visible = "false";
    });

    canvas.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 && event.pointerType === "mouse") return;
        event.preventDefault();
        if (pillMode !== "tools") {
            pillMode = "tools";
            syncPillUi();
        }
        canvas.setPointerCapture(event.pointerId);
        activeStroke = {
            tool: activeTool,
            color: activeColor,
            size: SIZE_STEPS[sizeIdx],
            points: [getCanvasPoint(event)],
        };
        redoStack = [];
        redrawCanvas();
        if (activeTool !== "eraser") {
            lastDrawSoundAt = performance.now();
            void playSound("write", { volume: 0.13, durationMs: 620, playbackRate: 1.15 });
        }
    });

    canvas.addEventListener("pointermove", (event) => {
        if (!activeStroke) return;
        event.preventDefault();
        const pt = getCanvasPoint(event);
        const prev = activeStroke.points[activeStroke.points.length - 1];
        if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.3) {
            activeStroke.points.push(pt);
            redrawCanvas();
            const now = performance.now();
            if (activeTool !== "eraser" && now - lastDrawSoundAt >= 520) {
                lastDrawSoundAt = now;
                void playSound("write", { volume: 0.11, durationMs: 540, playbackRate: 1.1 });
            }
        }
    });

    const finishStroke = (event: PointerEvent) => {
        if (!activeStroke) return;
        if (canvas.hasPointerCapture(event.pointerId)) {
            canvas.releasePointerCapture(event.pointerId);
        }
        strokes.push(activeStroke);
        activeStroke = null;
        stopWritingSound();
        redrawCanvas();
    };

    canvas.addEventListener("pointerup", finishStroke);
    canvas.addEventListener("pointercancel", finishStroke);

    toolButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const next = btn.dataset.gbTool as ToolId | undefined;
            if (!next) return;
            activeTool = next;
            syncCanvasControls();
            void playSound("tick", { volume: 0.16, playbackRate: 1.1 });
        });
    });

    openColorsBtn?.addEventListener("click", () => {
        pillMode = "colors";
        syncPillUi();
        void playSound("tick", { volume: 0.15, playbackRate: 1.16 });
    });

    openSizeBtn?.addEventListener("click", () => {
        pillMode = "size";
        syncPillUi();
        void playSound("tick", { volume: 0.15, playbackRate: 1.05 });
    });

    backButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            pillMode = "tools";
            syncPillUi();
            void playSound("tick", { volume: 0.14, playbackRate: 0.94 });
        });
    });

    minimizeBtn?.addEventListener("click", () => {
        pillMinimized = true;
        pillMode = "tools";
        syncPillUi();
        void playSound("bookClose", { volume: 0.16, playbackRate: 1.2 });
    });

    miniBtn?.addEventListener("click", () => {
        pillMinimized = false;
        syncPillUi();
        void playSound("bookOpen", { volume: 0.16, playbackRate: 1.2 });
    });

    swatchButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const swatch = btn.dataset.gbSwatch;
            if (!swatch) return;
            activeColor = swatch;
            if (activeTool === "eraser") activeTool = "pen";
            syncCanvasControls();
            void playSound("tick", { volume: 0.14, playbackRate: 1.2 });
        });
    });

    colorInput?.addEventListener("input", () => {
        activeColor = colorInput.value;
        if (activeTool === "eraser") activeTool = "pen";
        syncCanvasControls();
    });

    sizeChoices.forEach((btn) => {
        btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.gbSizeChoice);
            if (Number.isNaN(idx) || idx < 0 || idx >= SIZE_STEPS.length) return;
            sizeIdx = idx;
            syncCanvasControls();
            void playSound("tick", { volume: 0.15, playbackRate: 0.92 + idx * 0.1 });
        });
    });

    const performUndo = () => {
        if (strokes.length === 0) return;
        const popped = strokes.pop();
        if (popped) redoStack.push(popped);
        redrawCanvas();
        void playSound("tick", { volume: 0.16, playbackRate: 0.88 });
    };

    const performRedo = () => {
        if (redoStack.length === 0) return;
        const restored = redoStack.pop();
        if (restored) strokes.push(restored);
        redrawCanvas();
        void playSound("tick", { volume: 0.16, playbackRate: 1.12 });
    };

    undoBtn?.addEventListener("click", performUndo);
    redoBtn?.addEventListener("click", performRedo);
    clearBtn?.addEventListener("click", () => {
        if (strokes.length === 0) return;
        strokes = [];
        redoStack = [];
        redrawCanvas();
        void playSound("swipe", { volume: 0.16 });
    });

    window.addEventListener("keydown", (event) => {
        const target = event.target;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
            event.preventDefault();
            if (event.shiftKey) performRedo();
            else performUndo();
        }
    });

    dialogClose?.addEventListener("click", () => dialog?.close());
    dialog?.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (isSubmitting) return;

        if (!hasVisibleInk()) {
            showToast("doodle something first!", "error");
            void playSound("tick", { volume: 0.16, playbackRate: 0.78 });
            return;
        }

        const captionText = captionInput?.value.trim() ?? "";
        if (!captionText) {
            showToast("say hi or sign your name first!", "error");
            captionInput?.focus();
            void playSound("tick", { volume: 0.16, playbackRate: 0.78 });
            return;
        }

        const drawing = exportStrokesToDataUrl(strokes);
        if (!drawing) {
            showToast("couldn't capture sketch, try again.", "error");
            return;
        }

        isSubmitting = true;
        submitBtn.disabled = true;
        const originalLabel = submitBtn.textContent;
        submitBtn.textContent = "snapping…";

        try {
            const response = await fetch("/api/guestbook", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    caption: captionText,
                    website: honeypotInput?.value ?? "",
                    drawing,
                }),
            });

            const payload = (await response.json().catch(() => ({}))) as {
                entry?: GuestbookEntry;
                error?: string;
            };

            if (!response.ok || !payload.entry) {
                showToast(payload.error || "couldn't pin card, try again.", "error");
                return;
            }

            entries = [payload.entry, ...entries];
            snapAndPlaceCard(payload.entry);
        } catch {
            showToast("connection dropped — try again.", "error");
        } finally {
            isSubmitting = false;
            submitBtn.disabled = false;
            submitBtn.textContent = originalLabel || "snap & pin";
        }
    });

    window.addEventListener("resize", updateCursorAppearance, { passive: true });
    redrawCanvas();
    void loadEntries();
}

initGuestbook();
document.addEventListener("astro:page-load", initGuestbook);
