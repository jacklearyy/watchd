import { fetchJson, stripHtml, yearOf } from "./http";
import type { FetchOptions, MediaDetails, MediaSummary } from "./types";

const API = "https://graphql.anilist.co";

const FIELDS = `id type format title { romaji english native } synonyms description(asHtml: false)
  startDate { year month day } coverImage { large } bannerImage genres duration episodes chapters volumes
  status averageScore trailer { id site } studios(isMain: true) { nodes { name } }
  staff(perPage: 8, sort: RELEVANCE) { edges { role node { name { full } } } } isAdult countryOfOrigin
  nextAiringEpisode { airingAt episode }`;
const RELATIONS = `relations { edges { relationType node { ${"id type title { romaji english native } startDate { year } coverImage { large } description(asHtml: false)"} } } }
  recommendations(perPage: 8, sort: RATING_DESC) { nodes { mediaRecommendation { id type title { romaji english native } startDate { year } coverImage { large } description(asHtml: false) } } }`;

async function gql<T>(query: string, variables: Record<string, unknown>, opts?: FetchOptions) {
  const res = await fetchJson<{ data: T }>(
    API,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) },
    opts,
  );
  return res.data;
}

export function normaliseAniList(m: any): MediaSummary {
  const type = m.type === "MANGA" ? "manga" : "anime";
  return {
    source: "anilist",
    externalId: String(m.id),
    type,
    title: m.title?.english || m.title?.romaji || m.title?.native || "Untitled",
    year: m.startDate?.year ?? null,
    posterUrl: m.coverImage?.large ?? null,
    synopsis: stripHtml(m.description),
  };
}

export async function searchAniList(query: string, kind: "anime" | "manga", opts?: FetchOptions): Promise<MediaSummary[]> {
  const q = `query ($search: String, $type: MediaType) { Page(perPage: 20) { media(search: $search, type: $type, isAdult: false, sort: SEARCH_MATCH) { ${FIELDS} } } }`;
  const data = await gql<{ Page: { media: any[] } }>(q, { search: query, type: kind.toUpperCase() }, opts);
  return data.Page.media.map(normaliseAniList);
}

export async function getAniListDetails(externalId: string, opts?: FetchOptions): Promise<MediaDetails> {
  const q = `query ($id: Int) { Media(id: $id) { ${FIELDS} ${RELATIONS} } }`;
  const { Media: m } = await gql<{ Media: any }>(q, { id: Number(externalId) }, opts);
  const base = normaliseAniList(m);
  const sd = m.startDate;
  const releaseDate = sd?.year
    ? `${sd.year}-${String(sd.month ?? 1).padStart(2, "0")}-${String(sd.day ?? 1).padStart(2, "0")}`
    : null;
  return {
    ...base,
    altTitles: [m.title?.romaji, m.title?.native, ...(m.synonyms ?? [])].filter((t: string, i: number, a: string[]) => t && t !== base.title && a.indexOf(t) === i),
    backdropUrl: m.bannerImage ?? null,
    releaseDate,
    genres: m.genres ?? [],
    runtimeMinutes: m.duration ?? null,
    runtimeIsEstimate: false,
    seasonCount: null,
    episodeCount: m.episodes ?? null,
    chapterCount: m.chapters ?? null,
    volumeCount: m.volumes ?? null,
    pageCount: null,
    status: m.status ? m.status.charAt(0) + m.status.slice(1).toLowerCase().replace(/_/g, " ") : null,
    communityRating: m.averageScore != null ? m.averageScore / 10 : null,
    trailerUrl: m.trailer?.site === "youtube" ? `https://www.youtube.com/watch?v=${m.trailer.id}` : null,
    credits: [
      ...(m.studios?.nodes ?? []).map((s: any) => ({ name: s.name, role: "Studio" })),
      ...(m.staff?.edges ?? []).map((e: any) => ({ name: e.node.name.full, role: e.role })),
    ],
    country: m.countryOfOrigin ?? null,
    nextRelease: m.nextAiringEpisode
      ? { date: new Date(m.nextAiringEpisode.airingAt * 1000).toISOString().slice(0, 10), label: `Episode ${m.nextAiringEpisode.episode}` }
      : m.status === "NOT_YET_RELEASED" && releaseDate
        ? { date: releaseDate, label: "Premiere" }
        : null,
    related: [
      ...(m.relations?.edges ?? [])
        .filter((e: any) => e.node && ["SEQUEL", "PREQUEL", "ADAPTATION", "SOURCE", "SIDE_STORY", "SPIN_OFF", "ALTERNATIVE", "PARENT"].includes(e.relationType))
        .map((e: any) => ({ ...normaliseAniList(e.node), relation: e.relationType.charAt(0) + e.relationType.slice(1).toLowerCase().replace(/_/g, " ") })),
      ...(m.recommendations?.nodes ?? [])
        .filter((n: any) => n.mediaRecommendation)
        .map((n: any) => ({ ...normaliseAniList(n.mediaRecommendation), relation: "Recommended" })),
    ].slice(0, 16),
  };
}

export type AniListSort = "TRENDING_DESC" | "POPULARITY_DESC" | "SCORE_DESC" | "START_DATE_DESC";

/** Curated AniList lists for the Discover page, optionally by genre or status. */
export async function getAniListList(
  kind: "anime" | "manga",
  sort: AniListSort,
  opts?: FetchOptions,
  filter: { genre?: string; status?: "RELEASING" | "NOT_YET_RELEASED" | "FINISHED"; maxPopularity?: number } = {},
): Promise<MediaSummary[]> {
  const q = `query ($type: MediaType, $sort: [MediaSort], $genre: String, $status: MediaStatus, $pop: Int) { Page(perPage: 20) { media(type: $type, sort: $sort, genre: $genre, status: $status, popularity_lesser: $pop, isAdult: false) { ${FIELDS} } } }`;
  const data = await gql<{ Page: { media: any[] } }>(q, { type: kind.toUpperCase(), sort: [sort], genre: filter.genre, status: filter.status, pop: filter.maxPopularity }, opts);
  return data.Page.media.map(normaliseAniList);
}

/** Resolve a MyAnimeList id to an AniList id (used by imports). */
export async function aniListIdFromMal(malId: string, kind: "anime" | "manga", opts?: FetchOptions): Promise<string | null> {
  const q = `query ($id: Int, $type: MediaType) { Media(idMal: $id, type: $type) { id } }`;
  try {
    const data = await gql<{ Media: { id: number } | null }>(q, { id: Number(malId), type: kind.toUpperCase() }, opts);
    return data.Media ? String(data.Media.id) : null;
  } catch {
    return null;
  }
}

export { yearOf };
