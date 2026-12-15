/**
 * Media types supported by Watchd. New types (games, podcasts, audiobooks)
 * are added here and in the `media_type` Postgres enum.
 */
export const MEDIA_TYPES = ["movie", "tv", "anime", "book", "manga"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

/** Music is favourites-only for now and is not tracked in the library. */
export const FAVOURITE_ONLY_TYPES = ["song", "album", "artist"] as const;
export type FavouriteOnlyType = (typeof FAVOURITE_ONLY_TYPES)[number];

export type ConsumptionKind = "watch" | "read";

export const MEDIA_TYPE_META: Record<
  MediaType,
  { label: string; plural: string; kind: ConsumptionKind; unit: "episode" | "chapter" | "page" | null }
> = {
  movie: { label: "Movie", plural: "Movies", kind: "watch", unit: null },
  tv: { label: "TV show", plural: "TV shows", kind: "watch", unit: "episode" },
  anime: { label: "Anime", plural: "Anime", kind: "watch", unit: "episode" },
  book: { label: "Book", plural: "Books", kind: "read", unit: "page" },
  manga: { label: "Manga", plural: "Manga", kind: "read", unit: "chapter" },
};

export function isMediaType(value: unknown): value is MediaType {
  return typeof value === "string" && (MEDIA_TYPES as readonly string[]).includes(value);
}
