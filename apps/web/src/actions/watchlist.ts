"use server";

import { PRIORITIES } from "@watchd/core";
import { z } from "zod";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { loadEntry, setStatus } from "@/lib/tracking";

/** Save the custom order of the priority queue (ids in order, first = next up). */
export async function reorderQueue(ids: string[]): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const list = z.array(z.uuid()).max(1000).parse(ids);
    await Promise.all(list.map((entryId, i) => db.from("library_entries").update({ queue_position: i + 1 }).eq("id", entryId)));
  });
}

export async function setPriority(entryId: string, priority: string | null): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const value = priority ? z.enum(PRIORITIES).parse(priority) : null;
    const { error } = await db.from("library_entries").update({ priority: value }).eq("id", z.uuid().parse(entryId));
    if (error) throw new UserError(error.message);
  });
}

/** Add to or remove from the "up next" queue. */
export async function setQueued(entryId: string, queued: boolean): Promise<ActionResult> {
  return runAction(async ({ db, user }) => {
    let position: number | null = null;
    if (queued) {
      const { data } = await db.from("library_entries").select("queue_position").eq("user_id", user.id).not("queue_position", "is", null).order("queue_position", { ascending: false }).limit(1);
      position = (data?.[0]?.queue_position ?? 0) + 1;
    }
    const { error } = await db.from("library_entries").update({ queue_position: position }).eq("id", z.uuid().parse(entryId));
    if (error) throw new UserError(error.message);
  });
}

/** Start watching or reading now: status becomes Watching/Reading and it leaves the queue. */
export async function startNow(entryId: string): Promise<ActionResult> {
  return runAction(async ({ db, today }) => {
    const e = await loadEntry(db, z.uuid().parse(entryId));
    await setStatus(db, e, "in_progress", today);
    await db.from("library_entries").update({ queue_position: null, started_on: e.started_on ?? today }).eq("id", e.id);
  });
}
