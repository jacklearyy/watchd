import { fetchJson, yearOf } from "./http";
import type { EpisodeInfo, FetchOptions, MediaDetails, MediaSummary } from "./types";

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

/**
 * GET from TMDB with either credential TMDB offers: the v4 "API Read Access
 * Token" (sent as a bearer token) or the shorter v3 "API Key" (sent as a
 * query parameter). Stray whitespace or a pasted "Bearer " prefix is ignored.
 */
export function tmdbGet<T>(url: string, token: string, opts?: FetchOptions): Promise<T> {
  const t = token.trim().replace(/^Bearer\s+/i, "");
  if (/^[0-9a-f]{32}$/i.test(t)) {
    const u = new URL(url);
    u.searchParams.set("api_key", t);
    return fetchJson<T>(u.toString(), {}, opts);
  }
  return fetchJson<T>(url, { headers: { Authorization: `Bearer ${t}` } }, opts);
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
  const data = await tmdbGet<{ results: TmdbItem[] }>(url, token, opts);
  return data.results.slice(0, 20).map((r) => normaliseTmdb(r, kind));
}

export async function getTmdbDetails(externalId: string, token: string, opts?: FetchOptions): Promise<MediaDetails> {
  const [kind, id] = externalId.split(":") as ["movie" | "tv", string];
  const url = `${API}/${kind}/${id}?append_to_response=credits,videos,alternative_titles,recommendations&language=en-AU`;
  const d = await tmdbGet<any>(url, token, opts);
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
    country: d.origin_country?.[0] ?? d.production_countries?.[0]?.iso_3166_1 ?? null,
    nextRelease: d.next_episode_to_air?.air_date
      ? { date: d.next_episode_to_air.air_date, label: `S${d.next_episode_to_air.season_number} E${d.next_episode_to_air.episode_number}` }
      : kind === "movie" && d.release_date && d.status !== "Released"
        ? { date: d.release_date, label: "Release" }
        : null,
    related: (d.recommendations?.results ?? []).slice(0, 12).map((r: TmdbItem) => ({ ...normaliseTmdb(r, kind), relation: "Recommended" })),
  };
}

/** Every episode of a TV show, one request per season (capped at 40 seasons). */
export async function getTmdbEpisodes(externalId: string, seasonCount: number, token: string, opts?: FetchOptions): Promise<EpisodeInfo[]> {
  const [, id] = externalId.split(":");
  const seasons = Array.from({ length: Math.min(seasonCount, 40) }, (_, i) => i + 1);
  const results = await Promise.all(
    seasons.map((n) =>
      tmdbGet<any>(`${API}/tv/${id}/season/${n}?language=en-AU`, token, opts).catch(() => null),
    ),
  );
  return results.flatMap((s) =>
    (s?.episodes ?? []).map((e: any) => ({
      season: e.season_number,
      episode: e.episode_number,
      title: e.name || null,
      airDate: e.air_date || null,
      runtimeMinutes: e.runtime || null,
    })),
  );
}

export type TmdbList = "trending" | "popular" | "top_rated" | "upcoming" | "now_playing" | "airing_today" | "on_the_air" | "hidden";

/** Curated TMDB lists for the Discover page. */
export async function getTmdbList(kind: "movie" | "tv", list: TmdbList, token: string, opts?: FetchOptions, genreName?: string): Promise<MediaSummary[]> {
  let url =
    list === "trending"
      ? `${API}/trending/${kind}/week?language=en-AU`
      : list === "hidden" // well rated but not widely seen
        ? `${API}/discover/${kind}?sort_by=vote_average.desc&vote_average.gte=7.4&vote_count.gte=300&vote_count.lte=2500&language=en-AU`
        : `${API}/${kind}/${list}?language=en-AU&region=AU`;
  if (genreName) {
    const genres = await tmdbGet<{ genres: { id: number; name: string }[] }>(`${API}/genre/${kind}/list?language=en`, token, opts);
    const g = genres.genres.find((x) => x.name.toLowerCase() === genreName.toLowerCase());
    if (!g) return [];
    url = `${API}/discover/${kind}?with_genres=${g.id}&sort_by=popularity.desc&vote_count.gte=200&language=en-AU`;
  }
  const data = await tmdbGet<{ results: TmdbItem[] }>(url, token, opts);
  return data.results.slice(0, 20).map((r) => normaliseTmdb(r, kind));
}

/** Films directed by a person, most popular first, found by name (stored credits keep names only). */
export async function getTmdbDirectorFilms(name: string, token: string, opts?: FetchOptions): Promise<MediaSummary[]> {
  const people = await tmdbGet<{ results: { id: number; known_for_department?: string }[] }>(`${API}/search/person?query=${encodeURIComponent(name)}&language=en-AU`, token, opts);
  const person = people.results.find((p) => p.known_for_department === "Directing") ?? people.results[0];
  if (!person) return [];
  const credits = await tmdbGet<{ crew: (TmdbItem & { job?: string; popularity?: number })[] }>(`${API}/person/${person.id}/movie_credits?language=en-AU`, token, opts);
  const seen = new Set<number>();
  return credits.crew
    .filter((c) => c.job === "Director" && !seen.has(c.id) && seen.add(c.id))
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, 20)
    .map((c) => normaliseTmdb(c, "movie"));
}
