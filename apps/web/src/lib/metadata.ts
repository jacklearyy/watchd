import "server-only";
import type { MetadataConfig } from "@watchd/metadata";

/** Server-only metadata config. API keys never reach the browser or the mobile app. */
export function metadataConfig(revalidateSeconds = 60 * 60 * 6): MetadataConfig {
  return {
    tmdbToken: process.env.TMDB_READ_TOKEN || undefined,
    googleBooksKey: process.env.GOOGLE_BOOKS_API_KEY || undefined,
    // Next.js data cache: identical upstream requests are served from cache.
    init: { next: { revalidate: revalidateSeconds } },
  };
}
