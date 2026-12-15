import "server-only";
import { computeStats, periodRange, storedToRating, toCsv } from "@watchd/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll, loadUserData } from "./user-data";

const rating = (v: number | null) => (v == null ? null : storedToRating(v));
const extId = (ids: { source: string; external_id: string }[] | null) => ids?.find((i) => i.source !== "manual") ?? null;

/** Everything in an account, in the format `restoreBackup` reads back. */
export async function buildBackup(db: SupabaseClient, userId: string) {
  const own = (table: string, cols = "*") => fetchAll<any>((a, b) => db.from(table).select(cols).eq("user_id", userId).order("id").range(a, b));
  const [entries, events, reviews, lists, favourites, goals] = await Promise.all([
    own("library_entries"),
    own("consumption_events", "*, episode:media_episodes(season_number, episode_number)"),
    own("reviews"),
    own("lists"),
    own("favourites"),
    own("goals"),
  ]);
  const listItems = lists.length
    ? await fetchAll<any>((a, b) => db.from("list_items").select("*").in("list_id", lists.map((l) => l.id)).order("id").range(a, b))
    : [];
  const mediaIds = [...new Set([...entries, ...reviews, ...listItems, ...favourites].map((r) => r.media_id).filter(Boolean))] as string[];
  const media: any[] = [];
  for (let i = 0; i < mediaIds.length; i += 200) {
    const { data, error } = await db.from("media_items").select("*, media_external_ids(source, external_id)").in("id", mediaIds.slice(i, i + 200));
    if (error) throw new Error(error.message);
    media.push(...(data ?? []));
  }
  return {
    format: "watchd-backup" as const,
    version: 1 as const,
    exported_at: new Date().toISOString(),
    media: media.map(({ media_external_ids, ...item }) => ({ id: item.id, external: media_external_ids ?? [], item })),
    library_entries: entries,
    consumption_events: events,
    reviews,
    lists,
    list_items: listItems,
    favourites,
    goals,
  };
}

const MEDIA = "media:media_items!inner(type, title, release_year, media_external_ids(source, external_id))";

export async function libraryRows(db: SupabaseClient, userId: string) {
  const rows = await fetchAll<any>((a, b) => db.from("library_entries").select(`*, ${MEDIA}`).eq("user_id", userId).order("created_at").range(a, b));
  return rows.map((r) => {
    const ext = extId(r.media.media_external_ids);
    return {
      title: r.media.title,
      type: r.media.type,
      year: r.media.release_year,
      status: r.status,
      rating: rating(r.rating),
      priority: r.priority,
      progress: r.progress,
      started_on: r.started_on,
      completed_on: r.completed_on,
      rewatches: r.repeat_count,
      favourite: r.is_favourite,
      tags: r.tags ?? [],
      notes: r.notes,
      date_added: r.created_at.slice(0, 10),
      source: ext?.source ?? "manual",
      external_id: ext?.external_id ?? null,
      sample: r.is_demo,
    };
  });
}

export async function reviewRows(db: SupabaseClient, userId: string) {
  const rows = await fetchAll<any>((a, b) => db.from("reviews").select(`*, ${MEDIA}`).eq("user_id", userId).order("created_at").range(a, b));
  return rows.map((r) => ({
    title: r.media.title,
    type: r.media.type,
    year: r.media.release_year,
    rating: rating(r.rating),
    published_on: r.published_at?.slice(0, 10) ?? null,
    draft: !r.published_at,
    visibility: r.visibility,
    contains_spoilers: r.contains_spoilers,
    review: r.body,
    sample: r.is_demo,
  }));
}

export async function diaryRows(db: SupabaseClient, userId: string) {
  const rows = await fetchAll<any>((a, b) =>
    db.from("consumption_events").select(`*, episode:media_episodes(season_number, episode_number), ${MEDIA}`).eq("user_id", userId).order("occurred_on").order("created_at").range(a, b),
  );
  return rows.map((r) => ({
    date: r.occurred_on,
    title: r.media.title,
    type: r.media.type,
    kind: r.kind,
    season: r.episode?.season_number ?? null,
    episode: r.episode?.episode_number ?? null,
    quantity: r.quantity,
    minutes: r.minutes,
    runtime_source: r.runtime_source,
    rewatch: r.is_repeat,
    note: r.note,
    origin: r.origin,
  }));
}

export async function statsSummary(userId: string, today: string) {
  const data = await loadUserData(userId);
  const all = computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range: periodRange("all", today), today });
  const year = computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range: periodRange("year", today), today });
  return { generated_on: today, all_time: { consumption: all.consumption, ratings: all.ratings, habits: all.habits }, this_year: { consumption: year.consumption, ratings: year.ratings } };
}

export { toCsv };
