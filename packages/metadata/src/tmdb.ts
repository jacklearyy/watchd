import { fetchJson, yearOf } from "./http";
import type { FetchOptions, MediaDetails, MediaSummary } from "./types";

const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";

interface TmdbItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
}

function auth(token: string): RequestInit {
  return { headers: { Authorization: `Bearer ${token}` } };
}

export function normaliseTmdb(item: TmdbItem, kind: "movie" | "tv"): MediaSummary {
  return {
    source: "tmdb",
    externalId: `${kind}:${item.id}`,
    type: kind,
    title: (kind === "movie" ? item.title : item.name) ?? "Untitled",
    year: yearOf(kind === "movie" ? item.release_date : item.first_air_date),
    posterUrl: item.poster_path ? `${IMG}/w342${item.poster_path}` : null,
    synopsis: item.overview || null,
  };
}

export async function searchTmdb(
  query: string,
  kind: "movie" | "tv",
  token: string,
  opts?: FetchOptions,
): Promise<MediaSummary[]> {
  const url = `${API}/search/${kind}?query=${encodeURIComponent(query)}&include_adult=false&language=en-AU`;
  const data = await fetchJson<{ results: TmdbItem[] }>(url, auth(token), opts);
  return data.results.slice(0, 20).map((r) => normaliseTmdb(r, kind));
}

export async function getTmdbDetails(externalId: string, token: string, opts?: FetchOptions): Promise<MediaDetails> {
  const [kind, id] = externalId.split(":") as ["movie" | "tv", string];
  const url = `${API}/${kind}/${id}?append_to_response=credits,videos,alternative_titles&language=en-AU`;
  const d = await fetchJson<any>(url, auth(token), opts);
  const base = normaliseTmdb(d, kind);
  const trailer = (d.videos?.results ?? []).find((v: any) => v.site === "YouTube" && v.type === "Trailer");
  const crew = (d.credits?.crew ?? []).filter((c: any) => c.job === "Director").map((c: any) => ({ name: c.name, role: "Director" }));
  const creators = (d.created_by ?? []).map((c: any) => ({ name: c.name, role: "Creator" }));
  const cast = (d.credits?.cast ?? []).slice(0, 12).map((c: any) => ({ name: c.name, role: c.character ? `as ${c.character}` : "Cast" }));
  const alt = (d.alternative_titles?.titles ?? d.alternative_titles?.results ?? []).map((t: any) => t.title).slice(0, 8);
  const episodeRuntime: number | undefined = d.episode_run_time?.[0] ?? d.last_episode_to_air?.runtime;
  return {
    ...base,
    altTitles: [d.original_title ?? d.original_name, ...alt].filter((t, i, a) => t && t !== base.title && a.indexOf(t) === i),
    backdropUrl: d.backdrop_path ? `${IMG}/w1280${d.backdrop_path}` : null,
    releaseDate: (kind === "movie" ? d.release_date : d.first_air_date) || null,
    genres: (d.genres ?? []).map((g: any) => g.name),
    runtimeMinutes: kind === "movie" ? d.runtime || null : episodeRuntime || null,
    runtimeIsEstimate: kind === "tv",
    seasonCount: d.number_of_seasons ?? null,
    episodeCount: d.number_of_episodes ?? null,
    chapterCount: null,
    volumeCount: null,
    pageCount: null,
    status: d.status ?? null,
    communityRating: d.vote_count > 0 ? Math.round(d.vote_average * 10) / 10 : null,
    trailerUrl: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
    credits: [...creators, ...crew, ...cast],
  };
}
