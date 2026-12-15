import { fetchJson, stripHtml, yearOf } from "./http";
import type { FetchOptions, MediaDetails, MediaSummary } from "./types";

const API = "https://www.googleapis.com/books/v1/volumes";

function cover(v: any): string | null {
  const url: string | undefined = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail;
  return url ? url.replace("http://", "https://").replace("&edge=curl", "") : null;
}

export function normaliseGoogleBook(item: any): MediaSummary {
  const v = item.volumeInfo ?? {};
  return {
    source: "googlebooks",
    externalId: item.id,
    type: "book",
    title: v.subtitle ? `${v.title}: ${v.subtitle}` : v.title ?? "Untitled",
    year: yearOf(v.publishedDate),
    posterUrl: cover(v),
    synopsis: v.authors?.length ? `by ${v.authors.slice(0, 3).join(", ")}` : null,
  };
}

function keyParam(key?: string) {
  return key ? `&key=${encodeURIComponent(key)}` : "";
}

/** Google Books search; used as a fallback when Open Library has no match. A key is optional. */
export async function searchGoogleBooks(query: string, opts?: FetchOptions & { apiKey?: string }): Promise<MediaSummary[]> {
  const data = await fetchJson<{ items?: any[] }>(
    `${API}?q=${encodeURIComponent(query)}&maxResults=20&printType=books&langRestrict=en${keyParam(opts?.apiKey)}`,
    {},
    opts,
  );
  return (data.items ?? []).map(normaliseGoogleBook);
}

export async function getGoogleBookDetails(id: string, opts?: FetchOptions & { apiKey?: string }): Promise<MediaDetails> {
  const item = await fetchJson<any>(`${API}/${encodeURIComponent(id)}?${keyParam(opts?.apiKey).slice(1)}`, {}, opts);
  const v = item.volumeInfo ?? {};
  const base = normaliseGoogleBook(item);
  const date: string | undefined = v.publishedDate;
  return {
    ...base,
    synopsis: stripHtml(v.description),
    altTitles: [],
    backdropUrl: null,
    releaseDate: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : date ? `${date.slice(0, 4)}-01-01` : null,
    genres: [...new Set<string>((v.categories ?? []).flatMap((c: string) => c.split(" / ")))].slice(0, 6),
    runtimeMinutes: null,
    runtimeIsEstimate: false,
    seasonCount: null,
    episodeCount: null,
    chapterCount: null,
    volumeCount: null,
    pageCount: v.pageCount ?? null,
    status: null,
    communityRating: v.averageRating != null ? v.averageRating * 2 : null,
    trailerUrl: null,
    credits: (v.authors ?? []).map((name: string) => ({ name, role: "Author" })),
    country: null,
  };
}

/** Find a Google Books volume by ISBN (used by Goodreads imports). */
export async function findGoogleBookByIsbn(isbn: string, opts?: FetchOptions & { apiKey?: string }): Promise<MediaSummary | null> {
  const data = await fetchJson<{ items?: any[] }>(`${API}?q=isbn:${encodeURIComponent(isbn)}${keyParam(opts?.apiKey)}`, {}, opts);
  return data.items?.[0] ? normaliseGoogleBook(data.items[0]) : null;
}
