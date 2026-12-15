import { fetchJson, stripHtml } from "./http";
import type { FetchOptions, MediaDetails, MediaSummary } from "./types";

const API = "https://openlibrary.org";
const COVERS = "https://covers.openlibrary.org/b/id";

interface OlDoc {
  key: string; // "/works/OL123W"
  title: string;
  first_publish_year?: number;
  cover_i?: number;
  author_name?: string[];
  number_of_pages_median?: number;
}

export function normaliseOpenLibrary(d: OlDoc): MediaSummary {
  return {
    source: "openlibrary",
    externalId: d.key.replace("/works/", ""),
    type: "book",
    title: d.title,
    year: d.first_publish_year ?? null,
    posterUrl: d.cover_i ? `${COVERS}/${d.cover_i}-L.jpg` : null,
    synopsis: d.author_name?.length ? `by ${d.author_name.slice(0, 3).join(", ")}` : null,
  };
}

export async function searchOpenLibrary(query: string, opts?: FetchOptions): Promise<MediaSummary[]> {
  const fields = "key,title,first_publish_year,cover_i,author_name,number_of_pages_median";
  const url = `${API}/search.json?q=${encodeURIComponent(query)}&limit=20&fields=${fields}`;
  const data = await fetchJson<{ docs: OlDoc[] }>(url, {}, opts);
  return data.docs.map(normaliseOpenLibrary);
}

export async function getOpenLibraryDetails(workId: string, opts?: FetchOptions): Promise<MediaDetails> {
  const w = await fetchJson<any>(`${API}/works/${workId}.json`, {}, opts);
  const [authors, search] = await Promise.all([
    Promise.all(
      (w.authors ?? []).slice(0, 4).map((a: any) =>
        fetchJson<any>(`${API}${a.author.key}.json`, {}, opts).then((x) => x.name as string).catch(() => null),
      ),
    ),
    fetchJson<{ docs: OlDoc[] }>(
      `${API}/search.json?q=key:/works/${workId}&fields=first_publish_year,number_of_pages_median`,
      {},
      opts,
    ).catch(() => ({ docs: [] as OlDoc[] })),
  ]);
  const doc = search.docs[0];
  const description = typeof w.description === "string" ? w.description : w.description?.value;
  return {
    source: "openlibrary",
    externalId: workId,
    type: "book",
    title: w.title,
    year: doc?.first_publish_year ?? null,
    posterUrl: w.covers?.[0] ? `${COVERS}/${w.covers[0]}-L.jpg` : null,
    synopsis: stripHtml(description),
    altTitles: (w.subtitle ? [`${w.title}: ${w.subtitle}`] : []),
    backdropUrl: null,
    releaseDate: doc?.first_publish_year ? `${doc.first_publish_year}-01-01` : null,
    genres: (w.subjects ?? []).slice(0, 6),
    runtimeMinutes: null,
    runtimeIsEstimate: false,
    seasonCount: null,
    episodeCount: null,
    chapterCount: null,
    volumeCount: null,
    pageCount: doc?.number_of_pages_median ?? null,
    status: null,
    communityRating: null,
    trailerUrl: null,
    credits: authors.filter((n): n is string => Boolean(n)).map((name) => ({ name, role: "Author" })),
  };
}

/** Books trending on Open Library this week. */
export async function getOpenLibraryTrending(opts?: FetchOptions, subject?: string): Promise<MediaSummary[]> {
  if (subject) {
    const slug = subject.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const data = await fetchJson<{ works: any[] }>(`${API}/subjects/${slug}.json?limit=20&sort=rating`, {}, opts);
    return data.works.map((w) =>
      normaliseOpenLibrary({ key: w.key, title: w.title, first_publish_year: w.first_publish_year, cover_i: w.cover_id, author_name: w.authors?.map((a: any) => a.name) }),
    );
  }
  const data = await fetchJson<{ works: OlDoc[] }>(`${API}/trending/weekly.json?limit=20`, {}, opts);
  return data.works.map(normaliseOpenLibrary);
}
