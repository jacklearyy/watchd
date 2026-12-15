import "server-only";
import {
  MEDIA_TYPE_META,
  progressTotal,
  statusAfterProgress,
  type LibraryStatus,
  type MediaType,
  type RuntimeSource,
} from "@watchd/core";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Tracking rules. Every write here goes through the user's own Supabase
 * client, so row-level security guarantees users only touch their own rows.
 *
 * - Each viewing or reading session is a `consumption_events` row.
 * - `run` numbers viewings: 1 for the first time, 2 for the first rewatch...
 *   An entry's current run is `repeat_count + 1`.
 * - Series progress is the number of distinct episodes watched in the
 *   current run, so rewatches never double-count progress but still add
 *   watch time as separate events.
 */

export type Db = SupabaseClient;

export interface MediaRow {
  id: string;
  type: MediaType;
  title: string;
  poster_url: string | null;
  backdrop_url: string | null;
  release_date: string | null;
  release_year: number | null;
  genres: string[];
  runtime_minutes: number | null;
  runtime_source: RuntimeSource | null;
  episode_count: number | null;
  season_count: number | null;
  chapter_count: number | null;
  volume_count: number | null;
  page_count: number | null;
  credits: { name: string; role: string }[];
  country: string | null;
  is_manual: boolean;
  created_by: string | null;
  next_release_on: string | null;
  next_release_label: string | null;
  media_external_ids: { source: string; external_id: string }[];
}

export interface EntryRow {
  id: string;
  user_id: string;
  media_id: string;
  status: LibraryStatus;
  priority: string | null;
  queue_position: number | null;
  rating: number | null; // stored ×2
  progress: number;
  progress_volume: number | null;
  current_season: number | null;
  repeat_count: number;
  runtime_override_minutes: number | null;
  reading_minutes_override: number | null;
  started_on: string | null;
  completed_on: string | null;
  planned_start_on: string | null;
  is_favourite: boolean;
  notes: string | null;
  tags: string[];
  visibility: "public" | "private";
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  media: MediaRow;
}

export const ENTRY_SELECT = "*, media:media_items!inner(*, media_external_ids(source, external_id))";

export interface EpisodeRow {
  id: string;
  season_number: number;
  episode_number: number;
  title: string | null;
  air_date: string | null;
  runtime_minutes: number | null;
  runtime_source: RuntimeSource | null;
}

export class TrackingError extends Error {}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new TrackingError(res.error.message);
  return res.data;
}

export async function loadEntry(db: Db, entryId: string): Promise<EntryRow> {
  const { data, error } = await db.from("library_entries").select(ENTRY_SELECT).eq("id", entryId).maybeSingle();
  if (error) throw new TrackingError(error.message);
  if (!data) throw new TrackingError("That title isn't in your library.");
  return data as unknown as EntryRow;
}

export function currentRun(e: Pick<EntryRow, "repeat_count">) {
  return e.repeat_count + 1;
}

/** Runtime for one viewing of a movie: manual override, then stored metadata. */
export function movieRuntime(e: EntryRow): { minutes: number; source: RuntimeSource } | null {
  if (e.runtime_override_minutes) return { minutes: e.runtime_override_minutes, source: "manual" };
  if (e.media.runtime_minutes) return { minutes: e.media.runtime_minutes, source: e.media.runtime_source ?? "estimated" };
  return null;
}

/** Runtime for one episode: manual per-episode override, the episode's own runtime, then the series average (estimated). */
export function episodeRuntime(e: EntryRow, ep: Pick<EpisodeRow, "runtime_minutes" | "runtime_source"> | null): { minutes: number; source: RuntimeSource } | null {
  if (e.runtime_override_minutes) return { minutes: e.runtime_override_minutes, source: "manual" };
  if (ep?.runtime_minutes) return { minutes: ep.runtime_minutes, source: ep.runtime_source ?? "estimated" };
  if (e.media.runtime_minutes) {
    const src = e.media.runtime_source === "confirmed" && e.media.type === "anime" ? "confirmed" : e.media.runtime_source === "manual" ? "manual" : "estimated";
    return { minutes: e.media.runtime_minutes, source: src };
  }
  return null;
}

export function totalFor(e: EntryRow): number | null {
  return progressTotal(e.media.type, e.media);
}

// Movies -------------------------------------------------------------------

/** Log one viewing of a movie. A second viewing is recorded as a rewatch. */
export async function logMovieWatch(db: Db, e: EntryRow, date: string, note?: string | null, origin = "app") {
  const { count } = await db.from("consumption_events").select("id", { count: "exact", head: true }).eq("library_entry_id", e.id).eq("kind", "movie_watch");
  const previous = count ?? 0;
  const repeat_count = previous; // first viewing → 0 rewatches
  const rt = movieRuntime(e);
  const event = check(
    await db
      .from("consumption_events")
      .insert({
        user_id: e.user_id,
        library_entry_id: e.id,
        media_id: e.media_id,
        kind: "movie_watch",
        occurred_on: date,
        quantity: 1,
        minutes: rt?.minutes ?? null,
        runtime_source: rt?.source ?? null,
        is_repeat: previous > 0,
        run: previous + 1,
        note: note || null,
        origin,
      })
      .select("id")
      .single(),
  );
  check(
    await db
      .from("library_entries")
      .update({
        status: "completed",
        repeat_count,
        started_on: e.started_on ?? date,
        completed_on: !e.completed_on || date > e.completed_on ? date : e.completed_on,
        progress: 1,
      })
      .eq("id", e.id),
  );
  return (event as { id: string }).id;
}

// Series -------------------------------------------------------------------

export async function getEpisodes(db: Db, mediaId: string): Promise<EpisodeRow[]> {
  const out: EpisodeRow[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(
      await db
        .from("media_episodes")
        .select("id, season_number, episode_number, title, air_date, runtime_minutes, runtime_source")
        .eq("media_id", mediaId)
        .order("season_number")
        .order("episode_number")
        .range(from, from + 999),
    ) as EpisodeRow[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

/** Episode ids watched in the entry's current run. */
export async function watchedEpisodeIds(db: Db, e: EntryRow): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const rows = check(
      await db
        .from("consumption_events")
        .select("episode_id")
        .eq("library_entry_id", e.id)
        .eq("kind", "episode_watch")
        .eq("run", currentRun(e))
        .not("episode_id", "is", null)
        .range(from, from + 999),
    ) as { episode_id: string }[];
    rows.forEach((r) => ids.add(r.episode_id));
    if (rows.length < 1000) return ids;
  }
}

/** Make sure episode rows exist up to `upto` (placeholders when metadata has no episode list). */
export async function ensureEpisodeRows(db: Db, e: EntryRow, upto: number): Promise<EpisodeRow[]> {
  let eps = await getEpisodes(db, e.media_id);
  if (eps.length < upto) {
    const { error } = await db.rpc("ensure_episodes", { p_media: e.media_id, p_upto: upto });
    if (error) throw new TrackingError(error.message);
    eps = await getEpisodes(db, e.media_id);
  }
  return eps;
}

export async function markEpisodes(db: Db, e: EntryRow, episodes: EpisodeRow[], date: string, origin = "app") {
  const watched = await watchedEpisodeIds(db, e);
  const run = currentRun(e);
  const rows = episodes
    .filter((ep) => !watched.has(ep.id))
    .map((ep) => {
      const rt = episodeRuntime(e, ep);
      return {
        user_id: e.user_id,
        library_entry_id: e.id,
        media_id: e.media_id,
        episode_id: ep.id,
        kind: "episode_watch",
        occurred_on: date,
        quantity: 1,
        minutes: rt?.minutes ?? null,
        runtime_source: rt?.source ?? null,
        is_repeat: run > 1,
        run,
        origin,
      };
    });
  for (let i = 0; i < rows.length; i += 500) check(await db.from("consumption_events").insert(rows.slice(i, i + 500)));
}

export async function unmarkEpisodes(db: Db, e: EntryRow, episodeIds: string[]) {
  for (let i = 0; i < episodeIds.length; i += 200) {
    check(
      await db
        .from("consumption_events")
        .delete()
        .eq("library_entry_id", e.id)
        .eq("kind", "episode_watch")
        .eq("run", currentRun(e))
        .in("episode_id", episodeIds.slice(i, i + 200)),
    );
  }
}

async function completionEventFor(db: Db, e: EntryRow) {
  const { data } = await db
    .from("consumption_events")
    .select("id")
    .eq("library_entry_id", e.id)
    .eq("kind", "completion")
    .eq("run", currentRun(e))
    .maybeSingle();
  return data?.id as string | undefined;
}

async function addCompletion(db: Db, e: EntryRow, date: string, origin = "app") {
  if (await completionEventFor(db, e)) return;
  check(
    await db.from("consumption_events").insert({
      user_id: e.user_id,
      library_entry_id: e.id,
      media_id: e.media_id,
      kind: "completion",
      occurred_on: date,
      quantity: 1,
      minutes: null,
      is_repeat: currentRun(e) > 1,
      run: currentRun(e),
      origin,
    }),
  );
}

/** Recalculate a series' progress and status from its watched episodes. */
export async function refreshSeriesProgress(db: Db, entryId: string, date: string) {
  const e = await loadEntry(db, entryId);
  const watched = await watchedEpisodeIds(db, e);
  const eps = await getEpisodes(db, e.media_id);
  const total = e.media.episode_count ?? (eps.length || null);
  const progress = watched.size;
  const lastWatched = eps.filter((ep) => watched.has(ep.id)).at(-1);
  const done = total != null && total > 0 && progress >= total;
  let status: LibraryStatus = e.status;
  const patch: Partial<EntryRow> = { progress, current_season: lastWatched?.season_number ?? e.current_season };
  if (done) {
    await addCompletion(db, e, date);
    status = "completed";
    patch.completed_on = !e.completed_on || date > e.completed_on ? date : e.completed_on;
  } else {
    const completion = await completionEventFor(db, e);
    if (completion) check(await db.from("consumption_events").delete().eq("id", completion));
    if (e.status === "completed") status = progress > 0 ? "in_progress" : "planned";
    else status = statusAfterProgress(e.status, progress, total);
  }
  if (progress > 0 && !e.started_on) patch.started_on = date;
  patch.status = status;
  check(await db.from("library_entries").update(patch).eq("id", e.id));
}

/** Set series progress to `n` episodes, marking or unmarking episodes in order. */
export async function setSeriesProgress(db: Db, e: EntryRow, n: number, date: string) {
  const target = Math.max(0, Math.floor(n));
  const eps = await ensureEpisodeRows(db, e, target);
  const ordered = eps.slice(0, target);
  await markEpisodes(db, e, ordered, date);
  const beyond = eps.slice(target).map((ep) => ep.id);
  const watched = await watchedEpisodeIds(db, e);
  const toUnmark = beyond.filter((id) => watched.has(id));
  if (toUnmark.length) await unmarkEpisodes(db, e, toUnmark);
  await refreshSeriesProgress(db, e.id, date);
}

/** Mark the next unwatched episode (in season/episode order). */
export async function watchNextEpisode(db: Db, e: EntryRow, date: string) {
  const total = totalFor(e);
  let eps = await getEpisodes(db, e.media_id);
  if (total != null && eps.length < total) eps = await ensureEpisodeRows(db, e, total);
  const watched = await watchedEpisodeIds(db, e);
  let next = eps.find((ep) => !watched.has(ep.id));
  if (!next && (total == null || eps.length < total)) {
    eps = await ensureEpisodeRows(db, e, eps.length + 1);
    next = eps.find((ep) => !watched.has(ep.id));
  }
  if (!next) return;
  await markEpisodes(db, e, [next], date);
  await refreshSeriesProgress(db, e.id, date);
}

// Books and manga ------------------------------------------------------------

/** Set pages (books) or chapters (manga) read; increases are logged as reading sessions. */
export async function setReadProgress(
  db: Db,
  e: EntryRow,
  value: number,
  date: string,
  opts: { volume?: number | null; minutes?: number | null; origin?: string } = {},
) {
  const total = totalFor(e);
  const next = Math.max(0, Math.floor(total ? Math.min(value, total) : value));
  const delta = next - e.progress;
  if (delta > 0) {
    check(
      await db.from("consumption_events").insert({
        user_id: e.user_id,
        library_entry_id: e.id,
        media_id: e.media_id,
        kind: e.media.type === "book" ? "pages_read" : "chapter_read",
        occurred_on: date,
        quantity: delta,
        minutes: opts.minutes ?? null,
        runtime_source: opts.minutes ? "manual" : null,
        is_repeat: currentRun(e) > 1,
        run: currentRun(e),
        progress_after: next,
        origin: opts.origin ?? "app",
      }),
    );
  }
  const done = total != null && total > 0 && next >= total;
  const patch: Record<string, unknown> = { progress: next };
  if (opts.volume !== undefined) patch.progress_volume = opts.volume;
  if (next > 0 && !e.started_on) patch.started_on = date;
  if (done) {
    await addCompletion(db, e, date, opts.origin);
    patch.status = "completed";
    patch.completed_on = !e.completed_on || date > e.completed_on ? date : e.completed_on;
  } else {
    patch.status = e.status === "completed" ? "in_progress" : statusAfterProgress(e.status, next, total);
    if (e.status === "completed") {
      const completion = await completionEventFor(db, e);
      if (completion) check(await db.from("consumption_events").delete().eq("id", completion));
    }
  }
  check(await db.from("library_entries").update(patch).eq("id", e.id));
}

// Status -------------------------------------------------------------------

/**
 * Change status with the side effects users expect:
 * - Completed: a movie gets a viewing logged; a series has any unwatched
 *   episodes logged on that date; a book or manga jumps to its total.
 * - Rewatching/Rereading: starts a new run with progress reset to 0.
 * - Watching/Reading: sets the start date if missing.
 */
export async function setStatus(db: Db, e: EntryRow, status: LibraryStatus, date: string) {
  const unit = MEDIA_TYPE_META[e.media.type].unit;
  if (status === e.status && status !== "completed") return;

  if (status === "repeating") {
    const repeat_count = e.status === "completed" || e.status === "repeating" ? e.repeat_count + 1 : e.repeat_count;
    check(await db.from("library_entries").update({ status, repeat_count, progress: unit ? 0 : e.progress }).eq("id", e.id));
    return;
  }

  if (status === "completed") {
    if (!unit) {
      const { count } = await db
        .from("consumption_events")
        .select("id", { count: "exact", head: true })
        .eq("library_entry_id", e.id)
        .eq("kind", "movie_watch")
        .eq("run", currentRun(e));
      if (!count) await logMovieWatch(db, e, date);
      else check(await db.from("library_entries").update({ status, completed_on: e.completed_on ?? date }).eq("id", e.id));
      return;
    }
    const total = totalFor(e);
    if (unit === "episode") {
      const eps = await getEpisodes(db, e.media_id);
      const target = total ?? eps.length;
      if (target > 0) {
        await setSeriesProgress(db, e, target, date);
        return;
      }
    } else if (total) {
      await setReadProgress(db, e, total, date);
      return;
    }
    // Unknown length: record the completion without inventing progress.
    await addCompletion(db, e, date);
    check(await db.from("library_entries").update({ status, started_on: e.started_on ?? date, completed_on: date }).eq("id", e.id));
    return;
  }

  const patch: Record<string, unknown> = { status };
  if (status === "in_progress" && !e.started_on) patch.started_on = date;
  if (e.status === "completed" && status !== "dropped" && status !== "on_hold" && status !== "in_progress") patch.completed_on = null;
  check(await db.from("library_entries").update(patch).eq("id", e.id));
}

/** Create placeholder episode rows for series whose metadata gives only a count. */
export async function prepareEpisodes(db: Db, entryId: string) {
  const e = await loadEntry(db, entryId);
  if ((e.media.type === "tv" || e.media.type === "anime") && e.media.episode_count) await ensureEpisodeRows(db, e, e.media.episode_count);
}

/** Ensure the user has an entry for a media item; returns the entry id. */
export async function ensureEntry(db: Db, userId: string, mediaId: string, extra: Record<string, unknown> = {}): Promise<{ id: string; created: boolean }> {
  const { data } = await db.from("library_entries").select("id").eq("media_id", mediaId).eq("user_id", userId).maybeSingle();
  if (data) return { id: data.id, created: false };
  const created = check(
    await db.from("library_entries").insert({ user_id: userId, media_id: mediaId, status: "planned", ...extra }).select("id").single(),
  );
  return { id: (created as { id: string }).id, created: true };
}
