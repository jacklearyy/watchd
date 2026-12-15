import { fetchJson, stripHtml, yearOf } from "./http";
import type { FetchOptions, MediaDetails, MediaSummary } from "./types";

const API = "https://graphql.anilist.co";

const FIELDS = `id type format title { romaji english native } synonyms description(asHtml: false)
  startDate { year month day } coverImage { large } bannerImage genres duration episodes chapters volumes
  status averageScore trailer { id site } studios(isMain: true) { nodes { name } }
  staff(perPage: 8, sort: RELEVANCE) { edges { role node { name { full } } } } isAdult`;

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
  const q = `query ($id: Int) { Media(id: $id) { ${FIELDS} } }`;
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
  };
}

export { yearOf };
