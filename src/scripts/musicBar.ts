import { formatRelativeUnix, type MusicNowPayload } from "../utils/listenbrainz";

const REFRESH_MS = 45_000;

function applyBarState(bar: HTMLElement, payload: MusicNowPayload): void {
    const track = payload.track;
    const dot = bar.querySelector<HTMLElement>("[data-music-dot]");
    const stateEl = bar.querySelector<HTMLElement>("[data-music-state]");
    const trackEl = bar.querySelector<HTMLElement>("[data-music-track]");
    const timeEl = bar.querySelector<HTMLElement>("[data-music-time]");
    if (!track || !stateEl || !trackEl || !timeEl) return;

    if (dot) {
        dot.dataset.live = track.nowPlaying ? "true" : "false";
    }
    stateEl.textContent = track.nowPlaying ? "Now playing" : "Last played";
    trackEl.textContent = `${track.name} — ${track.artist}`;
    timeEl.textContent = track.nowPlaying ? "live" : formatRelativeUnix(track.uts);
    bar.dataset.ready = "true";
}

async function refreshBar(bar: HTMLElement): Promise<void> {
    try {
        const res = await fetch("/api/music?view=now", {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) return;
        const payload = (await res.json()) as MusicNowPayload;
        applyBarState(bar, payload);
    } catch {
        return;
    }
}

function initMusicBar(): void {
    const bar = document.querySelector<HTMLElement>("[data-music-bar]");
    if (!bar || bar.dataset.initialized === "true") return;
    bar.dataset.initialized = "true";

    void refreshBar(bar);

    window.setInterval(() => {
        if (document.visibilityState === "visible") {
            void refreshBar(bar);
        }
    }, REFRESH_MS);
}

initMusicBar();
document.addEventListener("astro:page-load", initMusicBar);
