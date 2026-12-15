import { getAniListList } from "./anilist";
import { getOpenLibraryTrending } from "./openlibrary";
import { getTmdbList } from "./tmdb";
import type { MediaSummary } from "./types";
import type { MetadataConfig } from "./index";

export const DISCOVER_SECTIONS = {
  trending: "Trending this week",
  movies: "Popular movies",
  tv: "Popular TV shows",
  anime: "Popular anime",
  books: "Popular books",
  manga: "Popular manga",
  upcoming: "Upcoming releases",
  recent: "Recently released",
  top: "Highest rated",
  hidden: "Hidden gems",
} as const;
export type DiscoverSection = keyof typeof DISCOVER_SECTIONS;

/** Interleave lists so mixed sections show every media type near the top. */
function interleave(...lists: MediaSummary[][]): MediaSummary[] {
  const out: MediaSummary[] = [];
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) for (const l of lists) if (l[i]) out.push(l[i]!);
  return out;
}

/**
 * Results for one Discover section. Sources that are unavailable (for
 * example TMDB without a key) are skipped so the rest still show.
 */
export async function getDiscoverSection(section: DiscoverSection, cfg: MetadataConfig, genre?: string): Promise<MediaSummary[]> {
  const tmdb = (kind: "movie" | "tv", list: Parameters<typeof getTmdbList>[1]) =>
    cfg.tmdbToken ? getTmdbList(kind, list, cfg.tmdbToken, cfg, genre).catch(() => []) : Promise.resolve([]);
  const ani = (kind: "anime" | "manga", sort: Parameters<typeof getAniListList>[1], status?: "RELEASING" | "NOT_YET_RELEASED", maxPopularity?: number) =>
    getAniListList(kind, sort, cfg, { genre, status, maxPopularity }).catch(() => []);
  switch (section) {
    case "trending":
      return interleave(await tmdb("movie", "trending"), await tmdb("tv", "trending"), await ani("anime", "TRENDING_DESC"), await getOpenLibraryTrending(cfg).catch(() => []), await ani("manga", "TRENDING_DESC"));
    case "movies":
      return tmdb("movie", "popular");
    case "tv":
      return tmdb("tv", "popular");
    case "anime":
      return ani("anime", "POPULARITY_DESC");
    case "manga":
      return ani("manga", "POPULARITY_DESC");
    case "books":
      return getOpenLibraryTrending(cfg, genre).catch(() => []);
    case "upcoming":
      return interleave(await tmdb("movie", "upcoming"), await ani("anime", "POPULARITY_DESC", "NOT_YET_RELEASED"));
    case "recent":
      return interleave(await tmdb("movie", "now_playing"), await tmdb("tv", "on_the_air"), await ani("anime", "POPULARITY_DESC", "RELEASING"));
    case "hidden":
      return interleave(await tmdb("movie", "hidden"), await ani("anime", "SCORE_DESC", undefined, 40000), await tmdb("tv", "hidden"), await ani("manga", "SCORE_DESC", undefined, 15000));
    case "top":
      return interleave(await tmdb("movie", "top_rated"), await tmdb("tv", "top_rated"), await ani("anime", "SCORE_DESC"), await ani("manga", "SCORE_DESC"));
  }
}
