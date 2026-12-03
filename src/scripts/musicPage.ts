import {
    formatRelativeUnix,
    type MusicAlbum,
    type MusicArtist,
    type MusicFullPayload,
    type MusicPeriod,
    type MusicTrack,
} from "../utils/listenbrainz";

const REFRESH_MS = 45_000;
const periodCache = new Map<MusicPeriod, MusicFullPayload>();

function clearChildren(el: Element): void {
    while (el.firstChild) el.removeChild(el.firstChild);
}

function createExternalLink(href: string, className: string): HTMLAnchorElement {
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.className = className;
    return a;
}

function renderNowCard(root: HTMLElement, payload: MusicFullPayload): void {
    const track = payload.nowPlaying;
    const dot = root.querySelector<HTMLElement>("[data-music-dot]");
    const statusEl = root.querySelector<HTMLElement>("[data-music-status]");
    const timeEl = root.querySelector<HTMLElement>("[data-music-time]");
    const titleEl = root.querySelector<HTMLAnchorElement>("[data-music-title]");
    const artistEl = root.querySelector<HTMLElement>("[data-music-artist]");
    const albumEl = root.querySelector<HTMLElement>("[data-music-album]");
    const coverHost = root.querySelector<HTMLElement>("[data-music-cover]");
    const statsEl = root.querySelector<HTMLElement>("[data-music-stats]");

    if (statsEl && payload.stats) {
        const s = payload.stats;
        statsEl.textContent = `${s.listenCount.toLocaleString("en-GB")} ${s.listenCount === 1 ? "listen" : "listens"} · ${s.albumCount.toLocaleString("en-GB")} ${s.albumCount === 1 ? "album" : "albums"} · ${s.artistCount.toLocaleString("en-GB")} ${s.artistCount === 1 ? "artist" : "artists"}`;
        statsEl.hidden = false;
    }

    if (!track) {
        if (artistEl) artistEl.textContent = "No listens logged yet.";
        return;
    }

    if (dot) dot.dataset.live = track.nowPlaying ? "true" : "false";
    if (statusEl) statusEl.textContent = track.nowPlaying ? "Now playing" : "Last played";
    if (timeEl) timeEl.textContent = track.nowPlaying ? "live" : formatRelativeUnix(track.uts);

    if (titleEl) {
        const label = titleEl.querySelector<HTMLElement>(".marker-hover") ?? titleEl;
        label.textContent = track.name;
        titleEl.href = track.url;
    }
    if (artistEl) artistEl.textContent = track.artist;
    if (albumEl) {
        albumEl.textContent = track.album;
        albumEl.hidden = !track.album;
    }

    if (coverHost) {
        clearChildren(coverHost);
        if (track.image) {
            const img = document.createElement("img");
            img.src = track.image;
            img.alt = `${track.album || track.name} cover`;
            img.className = "h-full w-full object-cover";
            img.loading = "eager";
            coverHost.appendChild(img);
        } else {
            const fallback = document.createElement("div");
            fallback.className = "cover-empty";
            fallback.textContent = track.artist.slice(0, 2).toUpperCase();
            coverHost.appendChild(fallback);
        }
    }
}

function renderAlbums(root: HTMLElement, albums: MusicAlbum[]): void {
    const grid = root.querySelector<HTMLElement>("[data-music-albums]");
    if (!grid) return;
    clearChildren(grid);

    if (albums.length === 0) {
        const empty = document.createElement("p");
        empty.className = "col-span-full font-mono text-xs text-ink-muted";
        empty.textContent = "No albums logged for this period yet.";
        grid.appendChild(empty);
        return;
    }

    for (const album of albums) {
        const li = document.createElement("li");
        const link = createExternalLink(album.url, "group flex flex-col gap-3");

        const frame = document.createElement("div");
        frame.className =
            "aspect-square w-full overflow-hidden rounded-md border border-ink/10 bg-surface";

        if (album.image) {
            const img = document.createElement("img");
            img.src = album.image;
            img.alt = `${album.name} — ${album.artist}`;
            img.loading = "lazy";
            img.className =
                "h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]";
            frame.appendChild(img);
        } else {
            const emptySleeve = document.createElement("div");
            emptySleeve.className = "sleeve-fallback";
            const t = document.createElement("span");
            t.className = "sleeve-fallback-title";
            t.textContent = album.name;
            const a = document.createElement("span");
            a.className = "sleeve-fallback-artist";
            a.textContent = album.artist;
            emptySleeve.append(t, a);
            frame.appendChild(emptySleeve);
        }

        const meta = document.createElement("div");
        meta.className = "flex flex-col gap-0.5";

        const nameEl = document.createElement("span");
        nameEl.className = "line-clamp-2 text-sm font-bold leading-snug";
        const marker = document.createElement("span");
        marker.className = "marker-hover";
        marker.textContent = album.name;
        nameEl.appendChild(marker);

        const sub = document.createElement("span");
        sub.className = "font-mono text-xs text-ink-muted tabular-nums";
        sub.textContent = `${album.artist} · ${album.playcount} ${album.playcount === 1 ? "play" : "plays"}`;

        meta.append(nameEl, sub);
        link.append(frame, meta);
        li.appendChild(link);
        grid.appendChild(li);
    }
}

function renderTracks(root: HTMLElement, tracks: MusicTrack[]): void {
    const list = root.querySelector<HTMLElement>("[data-music-recent]");
    if (!list) return;
    clearChildren(list);

    if (tracks.length === 0) {
        const empty = document.createElement("li");
        empty.className = "py-4 font-mono text-xs text-ink-muted";
        empty.textContent = "No recent tracks yet.";
        list.appendChild(empty);
        return;
    }

    for (const track of tracks) {
        const li = document.createElement("li");
        li.className = "py-3 first:pt-0 last:pb-0";

        const link = createExternalLink(
            track.url,
            "group flex items-center justify-between gap-4",
        );

        const left = document.createElement("div");
        left.className = "flex min-w-0 items-center gap-3";

        const thumb = document.createElement("div");
        thumb.className =
            "size-10 shrink-0 overflow-hidden rounded border border-ink/10 bg-surface";
        if (track.image) {
            const img = document.createElement("img");
            img.src = track.image;
            img.alt = "";
            img.loading = "lazy";
            img.className = "h-full w-full object-cover";
            thumb.appendChild(img);
        } else {
            const fb = document.createElement("div");
            fb.className = "cover-empty text-[0.625rem]";
            fb.textContent = track.artist.slice(0, 2).toUpperCase();
            thumb.appendChild(fb);
        }

        const textWrap = document.createElement("div");
        textWrap.className = "min-w-0";

        const title = document.createElement("div");
        title.className = "truncate text-sm font-bold";
        const marker = document.createElement("span");
        marker.className = "marker-hover";
        marker.textContent = track.name;
        title.appendChild(marker);

        const sub = document.createElement("div");
        sub.className = "truncate font-mono text-xs text-ink-muted";
        sub.textContent = track.album ? `${track.artist} · ${track.album}` : track.artist;

        textWrap.append(title, sub);
        left.append(thumb, textWrap);

        const time = document.createElement("span");
        time.className = track.nowPlaying
            ? "shrink-0 font-mono text-xs font-bold text-ink"
            : "shrink-0 font-mono text-xs text-ink-muted tabular-nums";
        time.textContent = track.nowPlaying ? "now" : formatRelativeUnix(track.uts);

        link.append(left, time);
        li.appendChild(link);
        list.appendChild(li);
    }
}

function renderArtists(root: HTMLElement, artists: MusicArtist[]): void {
    const list = root.querySelector<HTMLElement>("[data-music-artists]");
    if (!list) return;
    clearChildren(list);

    if (artists.length === 0) {
        const empty = document.createElement("li");
        empty.className = "py-3 font-mono text-xs text-ink-muted";
        empty.textContent = "No artists logged for this period yet.";
        list.appendChild(empty);
        return;
    }

    const maxPlays = Math.max(1, ...artists.map((a) => a.playcount));

    for (const artist of artists) {
        const li = document.createElement("li");
        li.className = "py-3 first:pt-0 last:pb-0";

        const link = createExternalLink(artist.url, "group flex flex-col gap-2");

        const top = document.createElement("div");
        top.className = "flex items-baseline justify-between gap-4";

        const name = document.createElement("span");
        name.className = "truncate text-sm font-bold";
        const marker = document.createElement("span");
        marker.className = "marker-hover";
        marker.textContent = artist.name;
        name.appendChild(marker);

        const count = document.createElement("span");
        count.className = "shrink-0 font-mono text-xs text-ink-muted tabular-nums";
        count.textContent = `${artist.playcount.toLocaleString("en-GB")} ${artist.playcount === 1 ? "play" : "plays"}`;

        top.append(name, count);

        const meter = document.createElement("div");
        meter.className = "h-1 w-full overflow-hidden rounded-full bg-inset";
        const fill = document.createElement("div");
        fill.className = "h-full rounded-full bg-ink/75";
        const pct = Math.max(4, Math.round((artist.playcount / maxPlays) * 100));
        fill.style.width = `${pct}%`;
        meter.appendChild(fill);

        link.append(top, meter);
        li.appendChild(link);
        list.appendChild(li);
    }
}

function setPeriodButtons(root: HTMLElement, active: MusicPeriod): void {
    root.querySelectorAll<HTMLButtonElement>("[data-music-period]").forEach((btn) => {
        const isActive = btn.dataset.musicPeriod === active;
        btn.setAttribute("aria-pressed", String(isActive));
        btn.dataset.active = isActive ? "true" : "false";
    });
}

async function loadMusic(
    root: HTMLElement,
    period: MusicPeriod,
    force = false,
): Promise<void> {
    if (!force && periodCache.has(period)) {
        const cached = periodCache.get(period)!;
        renderNowCard(root, cached);
        renderAlbums(root, cached.topAlbums);
        renderArtists(root, cached.topArtists);
        renderTracks(root, cached.recentTracks);
        return;
    }

    try {
        const res = await fetch(`/api/music?view=full&period=${encodeURIComponent(period)}`, {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) return;
        const payload = (await res.json()) as MusicFullPayload;
        periodCache.set(period, payload);
        renderNowCard(root, payload);
        renderAlbums(root, payload.topAlbums);
        renderArtists(root, payload.topArtists);
        renderTracks(root, payload.recentTracks);
    } catch {
        return;
    }
}

function initMusicPage(): void {
    const root = document.querySelector<HTMLElement>("[data-music-page]");
    if (!root || root.dataset.initialized === "true") return;
    root.dataset.initialized = "true";

    let currentPeriod: MusicPeriod = "overall";

    root.querySelectorAll<HTMLButtonElement>("[data-music-period]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const next = btn.dataset.musicPeriod as MusicPeriod | undefined;
            if (!next || next === currentPeriod) return;
            currentPeriod = next;
            setPeriodButtons(root, currentPeriod);
            void loadMusic(root, currentPeriod);
        });
    });

    void loadMusic(root, currentPeriod, true);

    window.setInterval(() => {
        if (document.visibilityState === "visible") {
            void loadMusic(root, currentPeriod, true);
        }
    }, REFRESH_MS);
}

initMusicPage();
document.addEventListener("astro:page-load", initMusicPage);
