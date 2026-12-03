const LISTENBRAINZ_API = "https://api.listenbrainz.org/1";
const USER_AGENT = "srikresna.tech/1.0 (https://srikresna.tech)";
const DEFAULT_USERNAME = "srikresna";

export type MusicPeriod = "7day" | "1month" | "overall";

export interface MusicTrack {
    name: string;
    artist: string;
    album: string;
    url: string;
    image: string | null;
    nowPlaying: boolean;
    uts: number | null;
}

export interface MusicAlbum {
    name: string;
    artist: string;
    playcount: number;
    url: string;
    image: string | null;
}

export interface MusicArtist {
    name: string;
    playcount: number;
    url: string;
}

export interface MusicStats {
    listenCount: number;
    albumCount: number;
    artistCount: number;
    profileUrl: string;
}

export interface MusicNowPayload {
    username: string;
    track: MusicTrack | null;
    fetchedAt: number;
}

export interface MusicFullPayload {
    username: string;
    period: MusicPeriod;
    stats: MusicStats | null;
    nowPlaying: MusicTrack | null;
    recentTracks: MusicTrack[];
    topAlbums: MusicAlbum[];
    topArtists: MusicArtist[];
    fetchedAt: number;
}

interface RawAdditionalInfo {
    origin_url?: string;
    spotify_id?: string;
    spotify_album_id?: string;
    spotify_artist_ids?: string[];
    release_mbid?: string;
    artist_mbids?: string[];
    recording_mbid?: string;
}

interface RawMbidMapping {
    caa_id?: number;
    caa_release_mbid?: string;
    release_mbid?: string;
    recording_mbid?: string;
    artist_mbids?: string[];
}

interface RawTrackMetadata {
    track_name?: string;
    artist_name?: string;
    release_name?: string;
    additional_info?: RawAdditionalInfo;
    mbid_mapping?: RawMbidMapping;
}

interface RawListen {
    listened_at?: number;
    playing_now?: boolean;
    track_metadata?: RawTrackMetadata;
}

interface RawListensResponse {
    payload?: {
        count?: number;
        listens?: RawListen[];
    };
}

interface RawListenCountResponse {
    payload?: {
        count?: number;
    };
}

interface RawReleaseStat {
    release_name?: string;
    artist_name?: string;
    listen_count?: number;
    release_mbid?: string;
    caa_id?: number;
    caa_release_mbid?: string;
}

interface RawReleasesResponse {
    payload?: {
        total_release_count?: number;
        releases?: RawReleaseStat[];
    };
}

interface RawArtistStat {
    artist_name?: string;
    listen_count?: number;
    artist_mbid?: string;
}

interface RawArtistsResponse {
    payload?: {
        total_artist_count?: number;
        artists?: RawArtistStat[];
    };
}

const oembedCache = new Map<string, string | null>();

export function isMusicPeriod(value: string | null): value is MusicPeriod {
    return value === "7day" || value === "1month" || value === "overall";
}

function toListenBrainzRange(period: MusicPeriod): string {
    if (period === "7day") return "week";
    if (period === "1month") return "month";
    return "all_time";
}

function getProfileUrl(username: string): string {
    return `https://listenbrainz.org/user/${encodeURIComponent(username)}/`;
}

function buildCaaThumb(releaseMbid?: string, caaId?: number): string | null {
    if (releaseMbid && caaId) {
        return `https://archive.org/download/mbid-${releaseMbid}/mbid-${releaseMbid}-${caaId}_thumb250.jpg`;
    }
    if (releaseMbid) {
        return `https://coverartarchive.org/release/${releaseMbid}/front-250`;
    }
    return null;
}

function extractSpotifyUrl(meta?: RawTrackMetadata): string | null {
    const info = meta?.additional_info;
    const candidates = [info?.spotify_album_id, info?.spotify_id, info?.origin_url];
    for (const raw of candidates) {
        if (typeof raw === "string" && raw.startsWith("https://open.spotify.com/")) {
            return raw;
        }
    }
    return null;
}

function extractTrackUrl(meta: RawTrackMetadata | undefined, username: string): string {
    const info = meta?.additional_info;
    if (info?.origin_url && info.origin_url.startsWith("http")) return info.origin_url;
    if (info?.spotify_id && info.spotify_id.startsWith("http")) return info.spotify_id;
    const recMbid = meta?.mbid_mapping?.recording_mbid || info?.recording_mbid;
    if (recMbid) return `https://musicbrainz.org/recording/${recMbid}`;
    return getProfileUrl(username);
}

function extractAlbumUrl(meta: RawTrackMetadata | undefined, username: string): string {
    const info = meta?.additional_info;
    if (info?.spotify_album_id && info.spotify_album_id.startsWith("http")) {
        return info.spotify_album_id;
    }
    const relMbid =
        meta?.mbid_mapping?.caa_release_mbid ||
        meta?.mbid_mapping?.release_mbid ||
        info?.release_mbid;
    if (relMbid) return `https://musicbrainz.org/release/${relMbid}`;
    return getProfileUrl(username);
}

function extractArtistUrl(meta: RawTrackMetadata | undefined, username: string): string {
    const info = meta?.additional_info;
    const spArtist = info?.spotify_artist_ids?.[0];
    if (spArtist && spArtist.startsWith("http")) return spArtist;
    const artMbid = meta?.mbid_mapping?.artist_mbids?.[0] || info?.artist_mbids?.[0];
    if (artMbid) return `https://musicbrainz.org/artist/${artMbid}`;
    return getProfileUrl(username);
}

async function resolveSpotifyThumbnail(url: string): Promise<string | null> {
    if (oembedCache.has(url)) {
        return oembedCache.get(url) ?? null;
    }
    try {
        const res = await fetch(
            `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`,
            {
                headers: { Accept: "application/json", "User-Agent": USER_AGENT },
                signal: AbortSignal.timeout(2500),
            },
        );
        if (!res.ok) {
            oembedCache.set(url, null);
            return null;
        }
        const data = (await res.json()) as { thumbnail_url?: string };
        const thumb = typeof data.thumbnail_url === "string" ? data.thumbnail_url : null;
        oembedCache.set(url, thumb);
        return thumb;
    } catch {
        return null;
    }
}

async function resolveCoverMap(urls: Iterable<string>): Promise<Map<string, string | null>> {
    const unique = [...new Set(urls)].slice(0, 16);
    const entries = await Promise.all(
        unique.map(async (u) => [u, await resolveSpotifyThumbnail(u)] as const),
    );
    return new Map(entries);
}

async function callListenBrainz<T>(path: string, token?: string): Promise<T | null> {
    const headers: Record<string, string> = {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
    };
    if (token) {
        headers.Authorization = `Token ${token}`;
    }
    try {
        const res = await fetch(`${LISTENBRAINZ_API}${path}`, {
            headers,
            signal: AbortSignal.timeout(7000),
        });
        if (res.status === 204 || !res.ok) return null;
        return (await res.json()) as T;
    } catch {
        return null;
    }
}

function normalizeListen(
    raw: RawListen,
    username: string,
    coverMap: Map<string, string | null>,
    forceNowPlaying = false,
): MusicTrack {
    const meta = raw.track_metadata;
    const caa = buildCaaThumb(
        meta?.mbid_mapping?.caa_release_mbid || meta?.mbid_mapping?.release_mbid,
        meta?.mbid_mapping?.caa_id,
    );
    const spUrl = extractSpotifyUrl(meta);
    const image = caa || (spUrl ? (coverMap.get(spUrl) ?? null) : null);
    const isNow = forceNowPlaying || raw.playing_now === true;
    const uts =
        !isNow && typeof raw.listened_at === "number" && raw.listened_at > 0
            ? raw.listened_at
            : null;
    return {
        name: meta?.track_name?.trim() || "Unknown track",
        artist: meta?.artist_name?.trim() || "Unknown artist",
        album: meta?.release_name?.trim() || "",
        url: extractTrackUrl(meta, username),
        image,
        nowPlaying: isNow,
        uts,
    };
}

function filterListensByPeriod(listens: RawListen[], period: MusicPeriod): RawListen[] {
    if (period === "overall") return listens;
    const nowSec = Math.floor(Date.now() / 1000);
    const cutoff = period === "7day" ? nowSec - 7 * 86400 : nowSec - 30 * 86400;
    const filtered = listens.filter((l) => (l.listened_at ?? 0) >= cutoff);
    return filtered.length > 0 ? filtered : listens;
}

function deriveAlbumsFromListens(
    listens: RawListen[],
    username: string,
): { albums: (MusicAlbum & { spUrl: string | null })[]; totalAlbums: number } {
    const bucket = new Map<
        string,
        {
            name: string;
            artist: string;
            playcount: number;
            url: string;
            caa: string | null;
            spUrl: string | null;
        }
    >();
    for (const item of listens) {
        const meta = item.track_metadata;
        const name = meta?.release_name?.trim();
        const artist = meta?.artist_name?.trim() || "Unknown artist";
        if (!name) continue;
        const key = `${name.toLowerCase()}::${artist.toLowerCase()}`;
        const existing = bucket.get(key);
        if (existing) {
            existing.playcount += 1;
            if (!existing.caa) {
                existing.caa = buildCaaThumb(
                    meta?.mbid_mapping?.caa_release_mbid || meta?.mbid_mapping?.release_mbid,
                    meta?.mbid_mapping?.caa_id,
                );
            }
            if (!existing.spUrl) existing.spUrl = extractSpotifyUrl(meta);
        } else {
            bucket.set(key, {
                name,
                artist,
                playcount: 1,
                url: extractAlbumUrl(meta, username),
                caa: buildCaaThumb(
                    meta?.mbid_mapping?.caa_release_mbid || meta?.mbid_mapping?.release_mbid,
                    meta?.mbid_mapping?.caa_id,
                ),
                spUrl: extractSpotifyUrl(meta),
            });
        }
    }
    const sorted = [...bucket.values()].sort((a, b) => b.playcount - a.playcount);
    return {
        totalAlbums: sorted.length,
        albums: sorted.slice(0, 8).map((a) => ({
            name: a.name,
            artist: a.artist,
            playcount: a.playcount,
            url: a.url,
            image: a.caa,
            spUrl: a.spUrl,
        })),
    };
}

function deriveArtistsFromListens(
    listens: RawListen[],
    username: string,
): { artists: MusicArtist[]; totalArtists: number } {
    const bucket = new Map<string, MusicArtist>();
    for (const item of listens) {
        const meta = item.track_metadata;
        const name = meta?.artist_name?.trim();
        if (!name) continue;
        const key = name.toLowerCase();
        const existing = bucket.get(key);
        if (existing) {
            existing.playcount += 1;
        } else {
            bucket.set(key, {
                name,
                playcount: 1,
                url: extractArtistUrl(meta, username),
            });
        }
    }
    const sorted = [...bucket.values()].sort((a, b) => b.playcount - a.playcount);
    return {
        totalArtists: sorted.length,
        artists: sorted.slice(0, 6),
    };
}

export async function fetchNowPlaying(
    username: string,
    token?: string,
): Promise<MusicNowPayload> {
    const encoded = encodeURIComponent(username);
    const [playingData, recentData] = await Promise.all([
        callListenBrainz<RawListensResponse>(`/user/${encoded}/playing-now`, token),
        callListenBrainz<RawListensResponse>(`/user/${encoded}/listens?count=1`, token),
    ]);

    const liveRaw = playingData?.payload?.listens?.[0] ?? null;
    const recentRaw = recentData?.payload?.listens?.[0] ?? null;
    const chosen = liveRaw ?? recentRaw;

    if (!chosen) {
        return { username, track: null, fetchedAt: Date.now() };
    }

    const spUrl = extractSpotifyUrl(chosen.track_metadata);
    const caa = buildCaaThumb(
        chosen.track_metadata?.mbid_mapping?.caa_release_mbid ||
            chosen.track_metadata?.mbid_mapping?.release_mbid,
        chosen.track_metadata?.mbid_mapping?.caa_id,
    );
    const coverMap = !caa && spUrl ? await resolveCoverMap([spUrl]) : new Map<string, string | null>();

    return {
        username,
        track: normalizeListen(chosen, username, coverMap, Boolean(liveRaw)),
        fetchedAt: Date.now(),
    };
}

export async function fetchMusicSnapshot(
    username: string,
    period: MusicPeriod = "overall",
    token?: string,
): Promise<MusicFullPayload> {
    const encoded = encodeURIComponent(username);
    const range = toListenBrainzRange(period);

    const [playingData, listensData, countData, releasesData, artistsData] = await Promise.all([
        callListenBrainz<RawListensResponse>(`/user/${encoded}/playing-now`, token),
        callListenBrainz<RawListensResponse>(`/user/${encoded}/listens?count=100`, token),
        callListenBrainz<RawListenCountResponse>(`/user/${encoded}/listen-count`, token),
        callListenBrainz<RawReleasesResponse>(
            `/stats/user/${encoded}/releases?range=${range}&count=8`,
            token,
        ),
        callListenBrainz<RawArtistsResponse>(
            `/stats/user/${encoded}/artists?range=${range}&count=6`,
            token,
        ),
    ]);

    const liveRaw = playingData?.payload?.listens?.[0] ?? null;
    const allListens = listensData?.payload?.listens ?? [];
    const recentRawSlice = allListens.slice(0, 12);

    const rawReleases = releasesData?.payload?.releases ?? [];
    const rawArtists = artistsData?.payload?.artists ?? [];
    const periodListens = filterListensByPeriod(allListens, period);

    const derivedAlbums =
        rawReleases.length === 0 ? deriveAlbumsFromListens(periodListens, username) : null;
    const derivedArtists =
        rawArtists.length === 0 ? deriveArtistsFromListens(periodListens, username) : null;

    const spotifyUrlsToResolve = new Set<string>();
    const collectSpotify = (meta?: RawTrackMetadata) => {
        const hasCaa = Boolean(
            meta?.mbid_mapping?.caa_release_mbid || meta?.mbid_mapping?.release_mbid,
        );
        if (hasCaa) return;
        const sp = extractSpotifyUrl(meta);
        if (sp) spotifyUrlsToResolve.add(sp);
    };

    if (liveRaw) collectSpotify(liveRaw.track_metadata);
    for (const item of recentRawSlice) collectSpotify(item.track_metadata);
    if (derivedAlbums) {
        for (const alb of derivedAlbums.albums) {
            if (!alb.image && alb.spUrl) spotifyUrlsToResolve.add(alb.spUrl);
        }
    }

    const coverMap = await resolveCoverMap(spotifyUrlsToResolve);

    const liveTrack = liveRaw ? normalizeListen(liveRaw, username, coverMap, true) : null;
    const recentTracksList = recentRawSlice.map((item) =>
        normalizeListen(item, username, coverMap, false),
    );
    const recentTracks = liveTrack
        ? [liveTrack, ...recentTracksList].slice(0, 12)
        : recentTracksList;
    const nowPlaying = liveTrack ?? recentTracksList[0] ?? null;

    const topAlbums: MusicAlbum[] =
        rawReleases.length > 0
            ? rawReleases.map((r) => ({
                  name: r.release_name?.trim() || "Unknown album",
                  artist: r.artist_name?.trim() || "Unknown artist",
                  playcount: Number(r.listen_count) || 0,
                  url: r.release_mbid
                      ? `https://musicbrainz.org/release/${r.release_mbid}`
                      : getProfileUrl(username),
                  image: buildCaaThumb(r.caa_release_mbid || r.release_mbid, r.caa_id),
              }))
            : (derivedAlbums?.albums ?? []).map((a) => ({
                  name: a.name,
                  artist: a.artist,
                  playcount: a.playcount,
                  url: a.url,
                  image: a.image || (a.spUrl ? (coverMap.get(a.spUrl) ?? null) : null),
              }));

    const topArtists: MusicArtist[] =
        rawArtists.length > 0
            ? rawArtists.map((a) => ({
                  name: a.artist_name?.trim() || "Unknown artist",
                  playcount: Number(a.listen_count) || 0,
                  url: a.artist_mbid
                      ? `https://musicbrainz.org/artist/${a.artist_mbid}`
                      : getProfileUrl(username),
              }))
            : (derivedArtists?.artists ?? []);

    const listenCount = countData?.payload?.count ?? allListens.length;
    const albumCount =
        releasesData?.payload?.total_release_count ??
        deriveAlbumsFromListens(allListens, username).totalAlbums;
    const artistCount =
        artistsData?.payload?.total_artist_count ??
        deriveArtistsFromListens(allListens, username).totalArtists;

    const hasAnyData = listenCount > 0 || Boolean(nowPlaying) || topAlbums.length > 0;
    const stats: MusicStats | null = hasAnyData
        ? {
              listenCount,
              albumCount,
              artistCount,
              profileUrl: getProfileUrl(username),
          }
        : null;

    return {
        username,
        period,
        stats,
        nowPlaying,
        recentTracks,
        topAlbums,
        topArtists,
        fetchedAt: Date.now(),
    };
}

export function formatRelativeUnix(uts: number | null, nowMs = Date.now()): string {
    if (!uts) return "";
    const diffSec = Math.max(0, Math.floor(nowMs / 1000 - uts));
    if (diffSec < 60) return "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}h ago`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 7) return `${diffDay}d ago`;
    const parts = new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
    }).formatToParts(new Date(uts * 1000));
    const day = parts.find((p) => p.type === "day")?.value ?? "";
    const month = (parts.find((p) => p.type === "month")?.value ?? "").slice(0, 3);
    return `${day} ${month}`;
}

function readBuildConfig(): { username: string; token?: string } {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const procEnv =
        typeof process !== "undefined"
            ? (process.env as Record<string, string | undefined>)
            : undefined;
    const username =
        metaEnv?.LISTENBRAINZ_USERNAME || procEnv?.LISTENBRAINZ_USERNAME || DEFAULT_USERNAME;
    const token = metaEnv?.LISTENBRAINZ_TOKEN || procEnv?.LISTENBRAINZ_TOKEN || undefined;
    return { username, token };
}

let cachedSnapshot: Promise<MusicFullPayload | null> | null = null;

export function getBuildTimeMusicSnapshot(): Promise<MusicFullPayload | null> {
    const isDev = Boolean(
        (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV,
    );
    const { username, token } = readBuildConfig();
    if (!username) return Promise.resolve(null);
    if (isDev) {
        return fetchMusicSnapshot(username, "overall", token);
    }
    if (!cachedSnapshot) {
        cachedSnapshot = fetchMusicSnapshot(username, "overall", token);
    }
    return cachedSnapshot;
}
