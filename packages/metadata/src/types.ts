import type { MediaType } from "@watchd/core";

export type Source = "tmdb" | "anilist" | "openlibrary";

/** A search hit, normalised across every source. */
export interface MediaSummary {
  source: Source;
  externalId: string;
  type: MediaType;
  title: string;
  year: number | null;
  posterUrl: string | null;
  synopsis: string | null;
}

export interface Person {
  name: string;
  role: string;
}

/** Full metadata for a media page and for storing in media_items. */
export interface MediaDetails extends MediaSummary {
  altTitles: string[];
  backdropUrl: string | null;
  releaseDate: string | null;
  genres: string[];
  runtimeMinutes: number | null;
  runtimeIsEstimate: boolean;
  seasonCount: number | null;
  episodeCount: number | null;
  chapterCount: number | null;
  volumeCount: number | null;
  pageCount: number | null;
  status: string | null;
  communityRating: number | null; // out of 10
  trailerUrl: string | null;
  credits: Person[];
}

export class MetadataError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "MetadataError";
  }
}

export interface FetchOptions {
  fetch?: typeof fetch;
  /** Extra init merged into each request, e.g. Next.js `{ next: { revalidate } }`. */
  init?: RequestInit & Record<string, unknown>;
}
