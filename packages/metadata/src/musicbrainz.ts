import { fetchJson, yearOf } from "./http";
import type { FetchOptions, MusicItem } from "./types";

const API = "https://musicbrainz.org/ws/2";
// MusicBrainz asks every client to identify itself with a meaningful User-Agent.
const HEADERS = { "User-Agent": "Watchd/0.2 (media tracker; https://github.com/watchd)" };

const ENTITY = { song: "recording", album: "release-group", artist: "artist" } as const;

/** Search MusicBrainz for songs, albums or artists to feature on a profile. */
export async function searchMusic(query: string, kind: MusicItem["kind"], opts?: FetchOptions): Promise<MusicItem[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const entity = ENTITY[kind];
  const data = await fetchJson<any>(`${API}/${entity}?query=${encodeURIComponent(q)}&limit=15&fmt=json`, { headers: HEADERS }, opts);
  if (kind === "artist") {
    return (data.artists ?? []).map((a: any) => ({
      kind, mbid: a.id, title: a.name, artist: a.disambiguation || a.country || null, year: yearOf(a["life-span"]?.begin), coverUrl: null,
    }));
  }
  if (kind === "album") {
    return (data["release-groups"] ?? []).map((r: any) => ({
      kind, mbid: r.id, title: r.title, artist: r["artist-credit"]?.map((c: any) => c.name).join(", ") ?? null,
      year: yearOf(r["first-release-date"]), coverUrl: `https://coverartarchive.org/release-group/${r.id}/front-250`,
    }));
  }
  return (data.recordings ?? []).map((r: any) => {
    const rg = r.releases?.[0]?.["release-group"]?.id;
    return {
      kind, mbid: r.id, title: r.title, artist: r["artist-credit"]?.map((c: any) => c.name).join(", ") ?? null,
      year: yearOf(r["first-release-date"]), coverUrl: rg ? `https://coverartarchive.org/release-group/${rg}/front-250` : null,
    };
  });
}
