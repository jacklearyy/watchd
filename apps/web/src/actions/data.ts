"use server";

import { MEDIA_TYPES, LIBRARY_STATUSES, isValidRating, ratingToStored, type ImportRow } from "@watchd/core";
import { aniListIdFromMal, findGoogleBookByIsbn, getMediaDetails, searchMedia, type Source } from "@watchd/metadata";
import { redirect } from "next/navigation";
import { z } from "zod";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { getCurrentUser } from "@/lib/auth";
import { metadataConfig } from "@/lib/metadata";
import { findMediaId, upsertMedia } from "@/lib/media-store";
import { removeSampleData, loadSampleData } from "@/lib/sample-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ensureEntry, loadEntry, logMovieWatch, prepareEpisodes, setReadProgress, setSeriesProgress, setStatus, type Db } from "@/lib/tracking";

// Sample data ----------------------------------------------------------------

export async function loadSample(): Promise<ActionResult> {
  return runAction(async ({ db, user, today }) => loadSampleData(db, user.id, today));
}

export async function removeSample(): Promise<ActionResult> {
  return runAction(async ({ db, user }) => removeSampleData(db, user.id));
}

// Import -----------------------------------------------------------------------

const rowSchema = z.object({
  line: z.number(),
  type: z.enum(MEDIA_TYPES),
  title: z.string().min(1).max(300),
  year: z.number().int().nullable(),
  status: z.enum(LIBRARY_STATUSES),
  rating: z.number().nullable(),
  watchedOn: z.string().nullable(),
  startedOn: z.string().nullable(),
  completedOn: z.string().nullable(),
  progress: z.number().int().nullable(),
  total: z.number().int().nullable(),
  rewatch: z.boolean(),
  review: z.string().max(20000).nullable(),
  tags: z.array(z.string().max(60)).max(30),
  externalSource: z.enum(["anilist", "mal", "tmdb", "openlibrary", "isbn"]).nullable(),
  externalId: z.string().max(100).nullable(),
  duplicate: z.enum(["library", "file"]).nullable().optional(),
});

const iso = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);

/** Find (or create) a media item for an import row. Online matching is best effort. */
async function resolveImportMedia(db: Db, userId: string, r: ImportRow, matchOnline: boolean): Promise<{ mediaId: string; matched: boolean }> {
  const cfg = metadataConfig();
  if (matchOnline) {
    try {
      let source: Source | null = null;
      let externalId: string | null = null;
      if (r.externalSource === "anilist" && r.externalId) [source, externalId] = ["anilist", r.externalId];
      else if (r.externalSource === "mal" && r.externalId && (r.type === "anime" || r.type === "manga")) {
        const id = await aniListIdFromMal(r.externalId, r.type, cfg);
        if (id) [source, externalId] = ["anilist", id];
      } else if (r.externalSource === "isbn" && r.externalId) {
        const hit = await findGoogleBookByIsbn(r.externalId, { ...cfg, apiKey: cfg.googleBooksKey });
        if (hit) [source, externalId] = ["googlebooks", hit.externalId];
      }
      if (!source && (r.type !== "movie" && r.type !== "tv" ? true : Boolean(cfg.tmdbToken))) {
        const hits = await searchMedia(r.title, r.type, cfg);
        const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
        const hit = hits.find((h) => norm(h.title) === norm(r.title) && (r.year == null || h.year == null || Math.abs(h.year - r.year) <= 1));
        if (hit) [source, externalId] = [hit.source, hit.externalId];
      }
      if (source && externalId) {
        const existing = await findMediaId(source, externalId);
        if (existing) return { mediaId: existing, matched: true };
        return { mediaId: await upsertMedia(await getMediaDetails(source, externalId, cfg)), matched: true };
      }
    } catch {
      // Fall back to a manual entry below.
    }
  }
  // Reuse a manual item the user already created with the same title and year.
  let q = db.from("media_items").select("id").eq("created_by", userId).eq("is_manual", true).eq("type", r.type).ilike("title", r.title);
  q = r.year ? q.eq("release_year", r.year) : q;
  const { data: own } = await q.limit(1);
  if (own?.[0]) return { mediaId: own[0].id, matched: false };
  const { data, error } = await db
    .from("media_items")
    .insert({
      type: r.type,
      title: r.title,
      release_date: r.year ? `${r.year}-01-01` : null,
      episode_count: r.type === "tv" || r.type === "anime" ? r.total : null,
      chapter_count: r.type === "manga" ? r.total : null,
      page_count: r.type === "book" ? r.total : null,
      is_manual: true,
      created_by: userId,
    })
    .select("id")
    .single();
  if (error) throw new UserError(error.message);
  await db.from("media_external_ids").insert({ media_id: data.id, source: "manual", external_id: data.id });
  return { mediaId: data.id, matched: false };
}

export type ImportSummary = { imported: number; rewatches: number; skipped: number; matched: number; failed: { line: number; title: string; error: string }[] };

/**
 * Import a batch of previewed rows. Existing library entries are never
 * overwritten: duplicates are skipped, except repeat diary rows which are
 * logged as extra viewings.
 */
export async function importRows(rows: unknown[], options: { matchOnline: boolean; reviewVisibility: "public" | "private" }): Promise<ActionResult<ImportSummary>> {
  return runAction(async ({ db, user, today }) => {
    const parsed = z.array(rowSchema).max(200).parse(rows) as (ImportRow & { duplicate?: "library" | "file" | null })[];
    const summary: ImportSummary = { imported: 0, rewatches: 0, skipped: 0, matched: 0, failed: [] };
    for (const r of parsed) {
      try {
        const { mediaId, matched } = await resolveImportMedia(db, user.id, r, options.matchOnline);
        if (matched) summary.matched++;
        const { id, created } = await ensureEntry(db, user.id, mediaId, { tags: r.tags.map((t) => t.toLowerCase()) });
        const date = iso(r.watchedOn) ?? iso(r.completedOn) ?? iso(r.startedOn) ?? today;
        if (!created) {
          // Same title again: for movies with a watch date it's another viewing; otherwise skip.
          if (r.type === "movie" && iso(r.watchedOn) && (r.rewatch || r.duplicate === "file")) {
            await logMovieWatch(db, await loadEntry(db, id), date, null, "import");
            summary.rewatches++;
          } else summary.skipped++;
          continue;
        }
        await prepareEpisodes(db, id);
        if (r.rating != null && isValidRating(r.rating)) await db.from("library_entries").update({ rating: ratingToStored(r.rating) }).eq("id", id);
        if (iso(r.startedOn)) await db.from("library_entries").update({ started_on: iso(r.startedOn) }).eq("id", id);
        let e = await loadEntry(db, id);
        if (r.type === "movie") {
          if (r.status === "completed") await logMovieWatch(db, e, date, null, "import");
          else await setStatus(db, e, r.status, date);
        } else if (r.type === "tv" || r.type === "anime") {
          if (r.status === "completed") await setStatus(db, e, "completed", date);
          else {
            if (r.progress) await setSeriesProgress(db, e, r.progress, date);
            e = await loadEntry(db, id);
            if (e.status !== r.status && r.status !== "repeating") await setStatus(db, e, r.status, date);
          }
        } else {
          if (r.status === "completed") await setStatus(db, e, "completed", date);
          else {
            if (r.progress) await setReadProgress(db, e, r.progress, date, { origin: "import" });
            e = await loadEntry(db, id);
            if (e.status !== r.status && r.status !== "repeating") await setStatus(db, e, r.status, date);
          }
        }
        await db.from("consumption_events").update({ origin: "import" }).eq("library_entry_id", id);
        if (r.review) {
          await db.from("reviews").insert({
            user_id: user.id,
            media_id: mediaId,
            library_entry_id: id,
            rating: r.rating != null && isValidRating(r.rating) ? ratingToStored(r.rating) : null,
            body: r.review,
            visibility: options.reviewVisibility,
            published_at: new Date(`${date}T12:00:00Z`).toISOString(),
          });
        }
        summary.imported++;
      } catch (err) {
        summary.failed.push({ line: r.line, title: r.title, error: err instanceof Error ? err.message : "Failed" });
      }
    }
    return summary;
  });
}

/** Keys of titles already in the library, for duplicate detection in the import preview. */
export async function libraryKeys(): Promise<string[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const db = await createClient();
  const { importKey } = await import("@watchd/core");
  const keys: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("library_entries").select("media:media_items!inner(type, title, release_year)").eq("user_id", user.id).range(from, from + 999);
    for (const r of (data ?? []) as any[]) {
      keys.push(importKey({ type: r.media.type, title: r.media.title, year: r.media.release_year }));
      keys.push(importKey({ type: r.media.type, title: r.media.title, year: null }));
    }
    if (!data || data.length < 1000) return keys;
  }
}

// Backup restore -------------------------------------------------------------

const backupSchema = z.object({
  format: z.literal("watchd-backup"),
  version: z.literal(1),
  media: z.array(z.object({ id: z.string(), external: z.array(z.object({ source: z.string(), external_id: z.string() })), item: z.record(z.string(), z.unknown()) })),
  library_entries: z.array(z.record(z.string(), z.unknown())),
  consumption_events: z.array(z.record(z.string(), z.unknown())),
  reviews: z.array(z.record(z.string(), z.unknown())),
  lists: z.array(z.record(z.string(), z.unknown())),
  list_items: z.array(z.record(z.string(), z.unknown())),
  favourites: z.array(z.record(z.string(), z.unknown())),
  goals: z.array(z.record(z.string(), z.unknown())),
});

const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
const ENTRY_COLS = ["status", "priority", "queue_position", "rating", "progress", "progress_volume", "current_season", "repeat_count", "runtime_override_minutes", "reading_minutes_override", "started_on", "completed_on", "planned_start_on", "is_favourite", "notes", "tags", "visibility", "created_at"];
const EVENT_COLS = ["kind", "occurred_on", "quantity", "minutes", "runtime_source", "is_repeat", "note", "run", "origin", "progress_after"];
const REVIEW_COLS = ["rating", "body", "contains_spoilers", "visibility", "published_at", "created_at"];
const MEDIA_COLS = ["type", "title", "alt_titles", "synopsis", "poster_url", "backdrop_url", "release_date", "genres", "runtime_minutes", "runtime_source", "episode_count", "season_count", "chapter_count", "volume_count", "page_count", "status", "community_rating", "trailer_url", "credits", "country"];

/**
 * Restore a Watchd JSON backup into this account. Merges without
 * overwriting: titles already in the library keep their current data.
 */
export async function restoreBackup(_: ActionResult, form: FormData): Promise<ActionResult<{ entries: number; skipped: number; lists: number }>> {
  return runAction(async ({ db, user }) => {
    const file = form.get("backup");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a backup file.");
    if (file.size > 50 * 1024 * 1024) throw new UserError("Backups must be 50 MB or smaller.");
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      throw new UserError("That file isn't valid JSON.");
    }
    const parsed = backupSchema.safeParse(json);
    if (!parsed.success) throw new UserError("That doesn't look like a Watchd backup (version 1).");
    const b = parsed.data;

    // Media: link to existing items by external id, otherwise create a manual copy.
    const mediaMap = new Map<string, string>();
    const admin = (() => { try { return createAdminClient(); } catch { return null; } })();
    for (const m of b.media) {
      const ext = m.external.find((x) => x.source !== "manual");
      let id = ext ? await findMediaId(ext.source as Source, ext.external_id).catch(() => null) : null;
      if (!id && ext && admin) {
        const { data } = await admin.from("media_items").insert(pick(m.item, MEDIA_COLS)).select("id").single();
        if (data) {
          const { error } = await admin.from("media_external_ids").insert({ media_id: data.id, source: ext.source, external_id: ext.external_id });
          if (error) { await admin.from("media_items").delete().eq("id", data.id); id = await findMediaId(ext.source as Source, ext.external_id); } else id = data.id;
        }
      }
      if (!id && !ext) {
        // Manual titles: reuse your own copy if this backup was restored before.
        let q = db.from("media_items").select("id").eq("created_by", user.id).eq("is_manual", true).eq("type", String(m.item.type)).eq("title", String(m.item.title));
        q = m.item.release_date ? q.eq("release_date", String(m.item.release_date)) : q.is("release_date", null);
        const { data: same } = await q.limit(1).maybeSingle();
        if (same) id = same.id;
      }
      if (!id) {
        const { data, error } = await db.from("media_items").insert({ ...pick(m.item, MEDIA_COLS), is_manual: true, created_by: user.id }).select("id").single();
        if (error) throw new UserError(`Couldn't restore “${String(m.item.title)}”: ${error.message}`);
        await db.from("media_external_ids").insert({ media_id: data.id, source: "manual", external_id: data.id });
        id = data.id;
      }
      mediaMap.set(m.id, id!);
    }

    const entryMap = new Map<string, string>();
    let entries = 0, skipped = 0;
    for (const e of b.library_entries) {
      const mediaId = mediaMap.get(String(e.media_id));
      if (!mediaId) continue;
      const { data: existing } = await db.from("library_entries").select("id").eq("user_id", user.id).eq("media_id", mediaId).maybeSingle();
      if (existing) { skipped++; continue; }
      const { data, error } = await db.from("library_entries").insert({ ...pick(e, ENTRY_COLS), user_id: user.id, media_id: mediaId }).select("id").single();
      if (error) throw new UserError(error.message);
      entryMap.set(String(e.id), data.id);
      entries++;
    }
    // Episode watches point at episode rows by season/number; recreate missing rows.
    const episodeIds = new Map<string, string>();
    const epKey = (m: string, s: number, n: number) => `${m}:${s}:${n}`;
    const wanted = new Map<string, { media_id: string; season_number: number; episode_number: number }>();
    for (const ev of b.consumption_events) {
      const ep = ev.episode as { season_number?: number; episode_number?: number } | null | undefined;
      const mediaId = mediaMap.get(String(ev.media_id));
      if (!ep || !mediaId || !entryMap.has(String(ev.library_entry_id)) || !Number.isInteger(ep.episode_number)) continue;
      const row = { media_id: mediaId, season_number: Number(ep.season_number ?? 1), episode_number: Number(ep.episode_number) };
      wanted.set(epKey(row.media_id, row.season_number, row.episode_number), row);
    }
    for (const mediaId of new Set([...wanted.values()].map((w) => w.media_id))) {
      const load = async () => {
        const { data } = await db.from("media_episodes").select("id, season_number, episode_number").eq("media_id", mediaId);
        for (const r of data ?? []) episodeIds.set(epKey(mediaId, r.season_number, r.episode_number), r.id);
      };
      await load();
      const missing = [...wanted.values()].filter((w) => w.media_id === mediaId && !episodeIds.has(epKey(mediaId, w.season_number, w.episode_number)));
      if (!missing.length) continue;
      if (admin) await admin.from("media_episodes").upsert(missing, { onConflict: "media_id,season_number,episode_number", ignoreDuplicates: true });
      else await db.rpc("ensure_episodes", { p_media: mediaId, p_upto: Math.max(...missing.map((m) => m.episode_number)) });
      await load();
    }
    const events = b.consumption_events
      .filter((ev) => entryMap.has(String(ev.library_entry_id)))
      .map((ev) => {
        const ep = ev.episode as { season_number?: number; episode_number?: number } | null | undefined;
        const mediaId = mediaMap.get(String(ev.media_id))!;
        const episode_id = ep ? episodeIds.get(epKey(mediaId, Number(ep.season_number ?? 1), Number(ep.episode_number))) ?? null : null;
        return { ...pick(ev, EVENT_COLS), user_id: user.id, library_entry_id: entryMap.get(String(ev.library_entry_id)), media_id: mediaId, episode_id };
      });
    for (let i = 0; i < events.length; i += 500) {
      const { error } = await db.from("consumption_events").insert(events.slice(i, i + 500));
      if (error) throw new UserError(error.message);
    }
    const reviews = b.reviews
      .filter((r) => mediaMap.has(String(r.media_id)) && (r.library_entry_id == null || entryMap.has(String(r.library_entry_id))))
      .map((r) => ({ ...pick(r, REVIEW_COLS), user_id: user.id, media_id: mediaMap.get(String(r.media_id)), library_entry_id: r.library_entry_id ? entryMap.get(String(r.library_entry_id)) : null }));
    if (reviews.length) await db.from("reviews").insert(reviews);

    let lists = 0;
    for (const l of b.lists) {
      const { data: same } = await db.from("lists").select("id").eq("user_id", user.id).eq("name", String(l.name)).maybeSingle();
      if (same) continue;
      const { data } = await db.from("lists").insert({ ...pick(l, ["name", "description", "is_ranked", "visibility"]), user_id: user.id }).select("id").single();
      if (!data) continue;
      lists++;
      const items = b.list_items.filter((i) => i.list_id === l.id && mediaMap.has(String(i.media_id))).map((i) => ({ list_id: data.id, media_id: mediaMap.get(String(i.media_id)), position: i.position, note: i.note ?? null }));
      if (items.length) await db.from("list_items").insert(items);
    }
    const { data: favNow } = await db.from("favourites").select("category").eq("user_id", user.id);
    const filled = new Set((favNow ?? []).map((f) => f.category));
    const favs = b.favourites
      .filter((f) => !filled.has(String(f.category)) && (f.music || mediaMap.has(String(f.media_id))))
      .map((f) => ({ user_id: user.id, category: f.category, position: f.position, music: f.music ?? null, media_id: f.media_id ? mediaMap.get(String(f.media_id)) : null }));
    if (favs.length) await db.from("favourites").insert(favs);
    const goals = b.goals.map((g) => ({ ...pick(g, ["title", "metric", "media_type", "target", "starts_on", "ends_on", "baseline"]), user_id: user.id }) as Record<string, unknown>);
    for (const g of goals) {
      const { data: same } = await db.from("goals").select("id").eq("user_id", user.id).eq("metric", String(g.metric)).eq("starts_on", String(g.starts_on)).eq("ends_on", String(g.ends_on)).eq("target", Number(g.target)).maybeSingle();
      if (!same) await db.from("goals").insert(g);
    }
    return { entries, skipped, lists };
  });
}

// Account deletion -----------------------------------------------------------

export async function deleteAccount(_: ActionResult, form: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in again." };
  const db = await createClient();
  const { data: profile } = await db.from("profiles").select("username").eq("id", user.id).single();
  if (!profile || form.get("confirm") !== profile.username) return { error: "Type your username exactly to confirm." };
  try {
    const admin = createAdminClient();
    for (const bucket of ["avatars", "banners", "list-covers"]) {
      const { data: files } = await admin.storage.from(bucket).list(user.id, { limit: 1000 });
      if (files?.length) await admin.storage.from(bucket).remove(files.map((f) => `${user.id}/${f.name}`));
    }
    // Manual titles you created are removed with your account; shared metadata stays.
    await admin.from("media_items").delete().eq("created_by", user.id).eq("is_manual", true);
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) return { error: error.message };
    await db.auth.signOut();
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't delete the account." };
  }
  redirect("/login?deleted=1");
}

// Account ----------------------------------------------------------------------

export async function changeEmail(_: ActionResult, form: FormData): Promise<ActionResult<{ message: string }>> {
  return runAction(async ({ db }) => {
    const email = z.string().trim().email().safeParse(form.get("email"));
    if (!email.success) throw new UserError("Enter a valid email address.");
    const { error } = await db.auth.updateUser({ email: email.data });
    if (error) throw new UserError(error.message);
    return { message: "Check both inboxes to confirm the change." };
  });
}

export async function changePassword(_: ActionResult, form: FormData): Promise<ActionResult<{ message: string }>> {
  return runAction(async ({ db }) => {
    const password = String(form.get("password") ?? "");
    if (password.length < 8) throw new UserError("Use at least 8 characters.");
    if (password !== form.get("confirm_password")) throw new UserError("The passwords don't match.");
    const { error } = await db.auth.updateUser({ password });
    if (error) throw new UserError(error.message);
    return { message: "Password updated." };
  });
}
