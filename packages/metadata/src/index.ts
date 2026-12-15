import type { MediaType } from "@watchd/core";
import { getAniListDetails, searchAniList } from "./anilist";
import { getGoogleBookDetails, searchGoogleBooks } from "./googlebooks";
import { getOpenLibraryDetails, searchOpenLibrary } from "./openlibrary";
import { getTmdbDetails, searchTmdb } from "./tmdb";
import { MetadataError, type FetchOptions, type MediaDetails, type MediaSummary, type Source } from "./types";

export * from "./types";
export { normaliseAniList } from "./anilist";
export { normaliseOpenLibrary } from "./openlibrary";
export { normaliseTmdb, getTmdbEpisodes, getTmdbList, getTmdbDirectorFilms, type TmdbList } from "./tmdb";
export { getAniListList, aniListIdFromMal, type AniListSort } from "./anilist";
export { getOpenLibraryTrending } from "./openlibrary";
export { normaliseGoogleBook, findGoogleBookByIsbn } from "./googlebooks";
export { searchMusic } from "./musicbrainz";
export { getDiscoverSection, DISCOVER_SECTIONS, type DiscoverSection } from "./discover";

export interface MetadataConfig extends FetchOptions {
  tmdbToken?: string;
  googleBooksKey?: string;
}

/** Search one media type against its primary source. */
export async function searchMedia(query: string, type: MediaType, cfg: MetadataConfig): Promise<MediaSummary[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  switch (type) {
    case "movie":
    case "tv":
      if (!cfg.tmdbToken) throw new MetadataError("TMDB is not configured", 501);
      return searchTmdb(q, type, cfg.tmdbToken, cfg);
    case "anime":
    case "manga":
      return searchAniList(q, type, cfg);
    case "book": {
      // Open Library first; fall back to Google Books when it fails or finds nothing.
      const ol = await searchOpenLibrary(q, cfg).catch(() => [] as MediaSummary[]);
      if (ol.length > 0) return ol;
      return searchGoogleBooks(q, { ...cfg, apiKey: cfg.googleBooksKey });
    }
  }
}

export async function getMediaDetails(source: Source, externalId: string, cfg: MetadataConfig): Promise<MediaDetails> {
  switch (source) {
    case "tmdb":
      if (!cfg.tmdbToken) throw new MetadataError("TMDB is not configured", 501);
      return getTmdbDetails(externalId, cfg.tmdbToken, cfg);
    case "anilist":
      return getAniListDetails(externalId, cfg);
    case "openlibrary":
      return getOpenLibraryDetails(externalId, cfg);
    case "googlebooks":
      return getGoogleBookDetails(externalId, { ...cfg, apiKey: cfg.googleBooksKey });
  }
}

export function isSource(s: string): s is Source {
  return s === "tmdb" || s === "anilist" || s === "openlibrary" || s === "googlebooks";
}
