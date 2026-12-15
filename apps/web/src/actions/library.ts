"use server";

import { LIBRARY_STATUSES, MEDIA_TYPES, PRIORITIES, isValidRating, ratingToStored, type LibraryStatus } from "@watchd/core";
import { isSource, type Source } from "@watchd/metadata";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isoDateOr, runAction, UserError, type ActionResult } from "@/lib/action";
import { saveLibraryEntry } from "@/lib/library";
import {
  ensureEntry,
  getEpisodes,
  loadEntry,
  logMovieWatch,
  markEpisodes,
  prepareEpisodes,
  refreshSeriesProgress,
  setReadProgress,
  setSeriesProgress,
  setStatus,
  unmarkEpisodes,
  watchNextEpisode,
  type EntryRow,
} from "@/lib/tracking";

const uuid = z.uuid();
const statusSchema = z.enum(LIBRARY_STATUSES);

function id(v: unknown): string {
  const r = uuid.safeParse(v);
  if (!r.success) throw new UserError("That item couldn't be found.");
  return r.data;
}

/** Add a title (by its source address) to the library with a status. */
export async function addToLibrary(source: string, externalId: string, status: LibraryStatus, extra?: { priority?: string }): Promise<ActionResult<{ entryId: string }>> {
  return runAction(async ({ db, user, today }) => {
    if (!(isSource(source) || source === "manual")) throw new UserError("Unknown media source.");
    statusSchema.parse(status);
    const res = await saveLibraryEntry(db, user.id, source as Source | "manual", externalId, status, today);
    if (res.error) throw new UserError(res.error);
    if (extra?.priority && (PRIORITIES as readonly string[]).includes(extra.priority)) {
      await db.from("library_entries").update({ priority: extra.priority }).eq("id", res.entryId!);
    }
    return { entryId: res.entryId! };
  });
}

export async function updateStatus(entryId: string, status: LibraryStatus, date?: string): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const e = await loadEntry(db, id(entryId));
    await setStatus(db, e, statusSchema.parse(status), isoDateOr(date ?? null, today));
  });
}

/** Log a viewing of a movie (a second viewing counts as a rewatch). */
export async function logWatch(entryId: string, date?: string, note?: string): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const e = await loadEntry(db, id(entryId));
    if (e.media.type !== "movie") throw new UserError("Use the episode tracker for series.");
    await logMovieWatch(db, e, isoDateOr(date ?? null, today), note?.slice(0, 500));
  });
}

/** Quick +1: next episode for series, next chapter for manga, or N pages for books. */
export async function quickIncrement(entryId: string, amount = 1): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const e = await loadEntry(db, id(entryId));
    if (e.media.type === "tv" || e.media.type === "anime") await watchNextEpisode(db, e, today);
    else if (e.media.type === "book" || e.media.type === "manga") await setReadProgress(db, e, e.progress + Math.max(1, Math.min(amount, 5000)), today);
    else await logMovieWatch(db, e, today);
  });
}

const progressSchema = z.object({
  value: z.coerce.number().int().min(0).max(100000),
  volume: z.coerce.number().int().min(0).max(10000).optional(),
  minutes: z.coerce.number().int().min(0).max(100000).optional(),
  date: z.string().optional(),
});

/** Set progress directly (episodes, chapters or pages). Increases are logged; reading time is optional. */
export async function setProgress(entryId: string, input: { value: number; volume?: number | null; minutes?: number | null; date?: string }): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const p = progressSchema.parse({ ...input, volume: input.volume ?? undefined, minutes: input.minutes || undefined });
    const e = await loadEntry(db, id(entryId));
    const date = isoDateOr(p.date ?? null, today);
    if (e.media.type === "tv" || e.media.type === "anime") await setSeriesProgress(db, e, p.value, date);
    else if (e.media.type === "book" || e.media.type === "manga") await setReadProgress(db, e, p.value, date, { volume: p.volume ?? null, minutes: p.minutes ?? null });
    else throw new UserError("Movies are tracked by viewings.");
  });
}

export async function toggleEpisode(entryId: string, episodeId: string, watched: boolean, date?: string): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const e = await loadEntry(db, id(entryId));
    const eps = await getEpisodes(db, e.media_id);
    const ep = eps.find((x) => x.id === episodeId);
    if (!ep) throw new UserError("Episode not found.");
    const d = isoDateOr(date ?? null, today);
    if (watched) await markEpisodes(db, e, [ep], d);
    else await unmarkEpisodes(db, e, [ep.id]);
    await refreshSeriesProgress(db, e.id, d);
  });
}

/** Mark every episode of a season (or up to and including one episode) as watched or unwatched. */
export async function markSeason(entryId: string, season: number, watched: boolean, uptoEpisode?: number): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const e = await loadEntry(db, id(entryId));
    const eps = (await getEpisodes(db, e.media_id)).filter((x) => x.season_number === season && (uptoEpisode == null || x.episode_number <= uptoEpisode));
    if (watched) await markEpisodes(db, e, eps, today);
    else await unmarkEpisodes(db, e, eps.map((x) => x.id));
    await refreshSeriesProgress(db, e.id, today);
  });
}

const optionalDate = z.union([z.literal(""), z.iso.date()]).optional().transform((v) => v || null);
const optionalInt = z.union([z.literal(""), z.coerce.number().int().min(1).max(100000)]).optional().transform((v) => (v === "" || v == null ? null : v));
const detailsSchema = z.object({
  started_on: optionalDate,
  completed_on: optionalDate,
  planned_start_on: optionalDate,
  priority: z.union([z.literal(""), z.enum(PRIORITIES)]).optional().transform((v) => v || null),
  notes: z.string().max(5000).optional().transform((v) => v?.trim() || null),
  tags: z.string().max(500).optional().transform((v) => [...new Set((v ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20)),
  runtime_override_minutes: optionalInt,
  reading_minutes_override: optionalInt,
  repeat_count: z.union([z.literal(""), z.coerce.number().int().min(0).max(1000)]).optional().transform((v) => (v === "" || v == null ? undefined : v)),
  visibility: z.enum(["public", "private"]).optional(),
});

/** Edit dates, priority, notes, tags, runtime override and visibility. */
export async function updateEntryDetails(entryId: string, form: FormData): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const parsed = detailsSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message ?? "Check the highlighted fields.");
    const d = parsed.data;
    if (d.started_on && d.completed_on && d.completed_on < d.started_on) throw new UserError("The completion date can't be before the start date.");
    // Only touch fields the form actually sent, so partial forms never clear other details.
    const patch: Record<string, unknown> = Object.fromEntries(Object.entries(d).filter(([k, v]) => form.has(k) && v !== undefined));
    const { error } = await db.from("library_entries").update(patch).eq("id", id(entryId));
    if (error) throw new UserError(error.message);
  });
}

/** Rate 1–10 in half points, or clear with null. Rating without a review is allowed. */
export async function setRating(entryId: string, rating: number | null): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    if (rating != null && !isValidRating(rating)) throw new UserError("Ratings run from 1 to 10 in half points.");
    const { error } = await db.from("library_entries").update({ rating: rating == null ? null : ratingToStored(rating) }).eq("id", id(entryId));
    if (error) throw new UserError(error.message);
  });
}

export async function toggleFavourite(entryId: string, value: boolean): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const { error } = await db.from("library_entries").update({ is_favourite: value }).eq("id", id(entryId));
    if (error) throw new UserError(error.message);
  });
}

export async function removeEntry(entryId: string): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const { error } = await db.from("library_entries").delete().eq("id", id(entryId));
    if (error) throw new UserError(error.message);
  });
}

/** Form-friendly wrapper used by plain <form action>. */
export async function removeEntryForm(entryId: string) {
  await removeEntry(entryId);
}

const bulkSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(500),
  action: z.enum(["status", "priority", "favourite", "unfavourite", "add_tag", "remove_tag", "visibility", "remove"]),
  value: z.string().max(60).optional(),
});

/** Bulk edit: status, priority, favourites, tags, visibility or removal. */
export async function bulkUpdate(input: z.input<typeof bulkSchema>): Promise<ActionResult<{ changed: number }>> {
  return runAction(async ({ db, today }) => {
    const { ids, action, value } = bulkSchema.parse(input);
    if (action === "remove") {
      const { error } = await db.from("library_entries").delete().in("id", ids);
      if (error) throw new UserError(error.message);
      return { changed: ids.length };
    }
    if (action === "status") {
      const status = statusSchema.parse(value);
      for (const entryId of ids) await setStatus(db, await loadEntry(db, entryId), status, today);
      return { changed: ids.length };
    }
    if (action === "add_tag" || action === "remove_tag") {
      const tag = (value ?? "").trim().toLowerCase();
      if (!tag) throw new UserError("Enter a tag.");
      const { data } = await db.from("library_entries").select("id, tags").in("id", ids);
      for (const row of (data ?? []) as Pick<EntryRow, "id" | "tags">[]) {
        const tags = action === "add_tag" ? [...new Set([...row.tags, tag])] : row.tags.filter((t) => t !== tag);
        await db.from("library_entries").update({ tags }).eq("id", row.id);
      }
      return { changed: ids.length };
    }
    const patch =
      action === "priority"
        ? { priority: value ? z.enum(PRIORITIES).parse(value) : null }
        : action === "visibility"
          ? { visibility: z.enum(["public", "private"]).parse(value) }
          : { is_favourite: action === "favourite" };
    const { error } = await db.from("library_entries").update(patch).in("id", ids);
    if (error) throw new UserError(error.message);
    return { changed: ids.length };
  });
}

const manualSchema = z.object({
  type: z.enum(MEDIA_TYPES),
  title: z.string().trim().min(1, "Enter a title.").max(300),
  alt_titles: z.string().max(500).optional(),
  synopsis: z.string().max(5000).optional(),
  release_date: optionalDate,
  genres: z.string().max(300).optional(),
  runtime_minutes: optionalInt,
  episode_count: optionalInt,
  season_count: optionalInt,
  chapter_count: optionalInt,
  volume_count: optionalInt,
  page_count: optionalInt,
  creators: z.string().max(500).optional(),
  poster_url: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).optional().transform((v) => v || null),
  status: z.union([z.literal(""), statusSchema]).optional(),
});

const CREATOR_ROLE = { movie: "Director", tv: "Creator", anime: "Studio", book: "Author", manga: "Author" } as const;

/** Create a title by hand when it can't be found in the external databases, then open it. */
export async function createManualMedia(_: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await runAction(async ({ db, user, today }) => {
    const parsed = manualSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message ?? "Check the form.");
    const m = parsed.data;
    const split = (s?: string) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    const { data: media, error } = await db
      .from("media_items")
      .insert({
        type: m.type,
        title: m.title,
        alt_titles: split(m.alt_titles),
        synopsis: m.synopsis?.trim() || null,
        release_date: m.release_date,
        genres: split(m.genres).slice(0, 10),
        runtime_minutes: m.runtime_minutes,
        runtime_source: m.runtime_minutes ? "manual" : null,
        episode_count: m.episode_count,
        season_count: m.season_count,
        chapter_count: m.chapter_count,
        volume_count: m.volume_count,
        page_count: m.page_count,
        poster_url: m.poster_url,
        credits: split(m.creators).map((name) => ({ name, role: CREATOR_ROLE[m.type] })),
        is_manual: true,
        created_by: user.id,
      })
      .select("id")
      .single();
    if (error) throw new UserError(error.message);
    await db.from("media_external_ids").insert({ media_id: media.id, source: "manual", external_id: media.id });
    if (m.status) {
      const { id: entryId } = await ensureEntry(db, user.id, media.id);
      await prepareEpisodes(db, entryId);
      await setStatus(db, await loadEntry(db, entryId), m.status, today);
    }
    return media.id as string;
  });
  if (result.ok && result.data) redirect(`/media/manual/${result.data}`);
  return result;
}

/** Edit a manual title you created (e.g. to correct runtime or episode count). */
export async function updateManualMedia(mediaId: string, form: FormData): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const parsed = manualSchema.partial().safeParse(Object.fromEntries(form));
    if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message ?? "Check the form.");
    const m = parsed.data;
    const split = (s?: string) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    const { error } = await db
      .from("media_items")
      .update({
        title: m.title,
        synopsis: m.synopsis?.trim() || null,
        release_date: m.release_date,
        genres: split(m.genres),
        runtime_minutes: m.runtime_minutes,
        runtime_source: m.runtime_minutes ? "manual" : null,
        episode_count: m.episode_count,
        chapter_count: m.chapter_count,
        volume_count: m.volume_count,
        page_count: m.page_count,
        poster_url: m.poster_url,
      })
      .eq("id", id(mediaId))
      .eq("is_manual", true);
    if (error) throw new UserError(error.message);
  });
}
