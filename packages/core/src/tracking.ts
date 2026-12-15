import { MEDIA_TYPE_META, type MediaType } from "./media";
import type { LibraryStatus } from "./status";

/** Unit for progress tracking: episodes, chapters or pages (movies have none). */
export function progressUnit(type: MediaType, plural = true): string | null {
  const unit = MEDIA_TYPE_META[type].unit;
  if (!unit) return null;
  return plural ? `${unit}s` : unit;
}

/** Total units for a media item, or null when unknown. */
export function progressTotal(type: MediaType, m: { episode_count?: number | null; chapter_count?: number | null; page_count?: number | null }): number | null {
  switch (MEDIA_TYPE_META[type].unit) {
    case "episode":
      return m.episode_count ?? null;
    case "chapter":
      return m.chapter_count ?? null;
    case "page":
      return m.page_count ?? null;
    default:
      return null;
  }
}

/**
 * Estimated minutes still needed to finish an item. Movies use the runtime;
 * series use remaining episodes × per-episode runtime. Books and manga return
 * null because reading speed varies.
 */
export function remainingMinutes(
  type: MediaType,
  m: { runtime_minutes: number | null; episode_count: number | null },
  progress: number,
  override?: number | null,
): number | null {
  const runtime = override ?? m.runtime_minutes;
  if (!runtime) return null;
  if (type === "movie") return runtime;
  if (type === "tv" || type === "anime") {
    if (m.episode_count == null) return null;
    return Math.max(0, m.episode_count - progress) * runtime;
  }
  return null;
}

/**
 * Status that should follow a progress change: reaching the total completes
 * the item, starting a planned item marks it in progress.
 */
export function statusAfterProgress(current: LibraryStatus, progress: number, total: number | null): LibraryStatus {
  if (total != null && total > 0 && progress >= total) return current === "repeating" ? "repeating" : "completed";
  if (progress > 0 && (current === "planned" || current === "on_hold")) return "in_progress";
  return current;
}

/** Human summary such as "Episode 5 of 12" or "Page 120 of 350". */
export function progressText(type: MediaType, progress: number, total: number | null): string | null {
  const unit = MEDIA_TYPE_META[type].unit;
  if (!unit) return null;
  const label = unit.charAt(0).toUpperCase() + unit.slice(1);
  return total ? `${label} ${progress.toLocaleString("en-AU")} of ${total.toLocaleString("en-AU")}` : `${label} ${progress.toLocaleString("en-AU")}`;
}

/** Pick a random element (injectable RNG for tests). */
export function pickRandom<T>(items: readonly T[], rng: () => number = Math.random): T | null {
  if (items.length === 0) return null;
  return items[Math.floor(rng() * items.length)]!;
}
