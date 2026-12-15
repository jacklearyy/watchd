"use server";

import { z } from "zod";
import { isoDateOr, runAction, UserError, type ActionResult } from "@/lib/action";
import { loadEntry, logMovieWatch, refreshSeriesProgress } from "@/lib/tracking";

const addSchema = z.object({
  entryId: z.uuid(),
  date: z.iso.date(),
  note: z.string().max(1000).optional(),
  minutes: z.union([z.literal(""), z.coerce.number().int().min(0).max(100000)]).optional(),
  kind: z.enum(["viewing", "note"]),
});

/**
 * Manual or backdated diary entry. A "viewing" of a movie logs a real watch
 * (counted in statistics); a "note" is a diary note with optional time spent.
 */
export async function addDiaryEntry(_: ActionResult, form: FormData): Promise<ActionResult> {
  return runAction(async ({ db, user, today }) => {
    const p = addSchema.safeParse(Object.fromEntries(form));
    if (!p.success) throw new UserError(p.error.issues[0]?.message ?? "Check the entry.");
    const d = p.data;
    if (d.date > today) throw new UserError("Diary entries can't be in the future.");
    const e = await loadEntry(db, d.entryId);
    if (d.kind === "viewing" && e.media.type === "movie") {
      await logMovieWatch(db, e, d.date, d.note, "manual");
      return;
    }
    const { error } = await db.from("consumption_events").insert({
      user_id: user.id,
      library_entry_id: e.id,
      media_id: e.media_id,
      kind: "manual",
      occurred_on: d.date,
      quantity: 1,
      minutes: d.minutes === "" || d.minutes == null ? null : d.minutes,
      runtime_source: d.minutes ? "manual" : null,
      note: d.note?.trim() || null,
      run: e.repeat_count + 1,
      origin: "manual",
    });
    if (error) throw new UserError(error.message);
  });
}

const editSchema = z.object({
  date: z.iso.date(),
  note: z.string().max(1000).optional(),
  minutes: z.union([z.literal(""), z.coerce.number().int().min(0).max(100000)]).optional(),
});

export async function updateDiaryEntry(eventId: string, form: FormData): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const p = editSchema.safeParse(Object.fromEntries(form));
    if (!p.success) throw new UserError(p.error.issues[0]?.message ?? "Check the entry.");
    if (p.data.date > today) throw new UserError("Diary entries can't be in the future.");
    const patch: Record<string, unknown> = { occurred_on: isoDateOr(p.data.date, today), note: p.data.note?.trim() || null };
    if (p.data.minutes !== undefined) {
      patch.minutes = p.data.minutes === "" ? null : p.data.minutes;
      if (p.data.minutes !== "") patch.runtime_source = "manual";
    }
    const { error } = await db.from("consumption_events").update(patch).eq("id", z.uuid().parse(eventId));
    if (error) throw new UserError(error.message);
  });
}

/** Remove a diary entry. Removing an episode or completion also updates the title's progress. */
export async function deleteDiaryEntry(eventId: string): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const { data: ev } = await db.from("consumption_events").select("id, kind, library_entry_id").eq("id", z.uuid().parse(eventId)).maybeSingle();
    if (!ev) throw new UserError("That diary entry no longer exists.");
    const { error } = await db.from("consumption_events").delete().eq("id", ev.id);
    if (error) throw new UserError(error.message);
    if (ev.kind === "episode_watch") await refreshSeriesProgress(db, ev.library_entry_id, today);
    if (ev.kind === "movie_watch") {
      const { count } = await db.from("consumption_events").select("id", { count: "exact", head: true }).eq("library_entry_id", ev.library_entry_id).eq("kind", "movie_watch");
      const e = await loadEntry(db, ev.library_entry_id);
      await db
        .from("library_entries")
        .update(count ? { repeat_count: count - 1 } : { repeat_count: 0, status: "planned", completed_on: null, progress: 0 })
        .eq("id", e.id);
    }
  });
}
