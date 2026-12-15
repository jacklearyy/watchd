import "server-only";
import { storedToRating, type Goal, type LibraryStatus, type MediaType, type StatEntry, type StatEvent, type StatReview } from "@watchd/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { mediaHref } from "./media-key";
import { createClient } from "./supabase/server";

/** Page through a PostgREST query (default page size is capped at 1,000 rows). */
export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export interface UserData {
  entries: StatEntry[];
  events: (StatEvent & { title: string; posterUrl: string | null; href: string; note: string | null; episode: { season_number: number; episode_number: number } | null; isDemo: boolean })[];
  reviews: (StatReview & { type: MediaType })[];
  goals: Goal[];
  hasDemo: boolean;
}

/**
 * Everything statistics need, loaded once per request with the user's own
 * client (RLS limits it to their rows). Per-user volumes are small enough to
 * aggregate in the app server, which keeps every number derived from real rows.
 */
export const loadUserData = cache(async (userId: string): Promise<UserData> => {
  const db: SupabaseClient = await createClient();
  const [entryRows, eventRows, reviewRows, goalRows] = await Promise.all([
    fetchAll<any>((a, b) =>
      db
        .from("library_entries")
        .select("id, media_id, status, rating, started_on, completed_on, created_at, repeat_count, is_favourite, is_demo, media:media_items!inner(type, title, poster_url, genres, release_year, country, credits, media_external_ids(source, external_id))")
        .eq("user_id", userId)
        .order("id")
        .range(a, b),
    ),
    fetchAll<any>((a, b) =>
      db
        .from("consumption_events")
        .select("id, library_entry_id, media_id, kind, occurred_on, quantity, minutes, runtime_source, is_repeat, note, origin, episode:media_episodes(season_number, episode_number), media:media_items!inner(type, title, poster_url, media_external_ids(source, external_id))")
        .eq("user_id", userId)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .range(a, b),
    ),
    fetchAll<any>((a, b) =>
      db.from("reviews").select("id, media_id, rating, published_at, created_at, media:media_items!inner(type)").eq("user_id", userId).order("id").range(a, b),
    ),
    db.from("goals").select("*").eq("user_id", userId).order("ends_on").then((r) => r.data ?? []),
  ]);

  const entries: StatEntry[] = entryRows.map((r) => ({
    id: r.id,
    mediaId: r.media_id,
    type: r.media.type,
    title: r.media.title,
    posterUrl: r.media.poster_url,
    href: mediaHref(r.media.media_external_ids, r.media_id),
    status: r.status as LibraryStatus,
    rating: r.rating == null ? null : storedToRating(r.rating),
    genres: r.media.genres ?? [],
    releaseYear: r.media.release_year,
    country: r.media.country,
    credits: Array.isArray(r.media.credits) ? r.media.credits : [],
    startedOn: r.started_on,
    completedOn: r.completed_on,
    createdAt: r.created_at.slice(0, 10),
    repeatCount: r.repeat_count,
    isFavourite: r.is_favourite,
  }));

  return {
    entries,
    events: eventRows.map((r) => ({
      id: r.id,
      entryId: r.library_entry_id,
      mediaId: r.media_id,
      type: r.media.type,
      kind: r.kind,
      date: r.occurred_on,
      quantity: r.quantity,
      minutes: r.minutes,
      runtimeSource: r.runtime_source,
      isRepeat: r.is_repeat,
      title: r.media.title,
      posterUrl: r.media.poster_url,
      href: mediaHref(r.media.media_external_ids, r.media_id),
      note: r.note,
      episode: r.episode,
      isDemo: r.origin === "demo",
    })),
    reviews: reviewRows
      .filter((r) => r.published_at)
      .map((r) => ({ id: r.id, mediaId: r.media_id, rating: r.rating == null ? null : storedToRating(r.rating), date: (r.published_at as string).slice(0, 10), type: r.media.type })),
    goals: goalRows.map((g: any) => ({
      id: g.id,
      title: g.title,
      metric: g.metric,
      mediaType: g.media_type,
      target: g.target,
      startsOn: g.starts_on,
      endsOn: g.ends_on,
      baseline: g.baseline,
    })),
    hasDemo: entryRows.some((r) => r.is_demo),
  };
});

export function formatMinutes(total: number): string {
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h < 48) return m ? `${h} h ${m} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return `${d} d ${h % 24} h`;
}

export function fmt(n: number): string {
  return n.toLocaleString("en-AU");
}
