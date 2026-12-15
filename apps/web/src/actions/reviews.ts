"use server";

import { isValidRating, ratingToStored } from "@watchd/core";
import { z } from "zod";
import { runAction, UserError, type ActionResult } from "@/lib/action";

const schema = z.object({
  id: z.union([z.literal(""), z.uuid()]).optional(),
  mediaId: z.uuid(),
  entryId: z.union([z.literal(""), z.uuid()]).optional(),
  eventId: z.union([z.literal(""), z.uuid()]).optional(),
  rating: z.union([z.literal(""), z.coerce.number()]).optional(),
  body: z.string().max(20000).optional(),
  spoilers: z.string().optional(),
  visibility: z.enum(["public", "private"]),
  intent: z.enum(["publish", "draft"]),
  syncRating: z.string().optional(),
});

/**
 * Save a review. A review may have a rating, text, or both. "Publish" sets a
 * publication date (and adds it to the diary); "draft" keeps it unpublished.
 * Private reviews are only ever visible to their author.
 */
export async function saveReview(_: ActionResult, form: FormData): Promise<ActionResult> {
  return runAction(async ({ db, user }) => {
    const p = schema.safeParse(Object.fromEntries(form));
    if (!p.success) throw new UserError(p.error.issues[0]?.message ?? "Check the review.");
    const r = p.data;
    const rating = r.rating === "" || r.rating == null ? null : r.rating;
    if (rating != null && !isValidRating(rating)) throw new UserError("Ratings run from 1 to 10 in half points.");
    const body = r.body?.trim() || null;
    if (rating == null && !body) throw new UserError("Add a rating, some words, or both.");
    const row = {
      user_id: user.id,
      media_id: r.mediaId,
      library_entry_id: r.entryId || null,
      consumption_event_id: r.eventId || null,
      rating: rating == null ? null : ratingToStored(rating),
      body,
      contains_spoilers: r.spoilers === "on",
      visibility: r.visibility,
    };
    if (r.id) {
      const { data: existing } = await db.from("reviews").select("published_at").eq("id", r.id).single();
      const published_at = r.intent === "publish" ? (existing?.published_at ?? new Date().toISOString()) : null;
      const { error } = await db.from("reviews").update({ ...row, published_at }).eq("id", r.id);
      if (error) throw new UserError(error.message);
    } else {
      const { error } = await db.from("reviews").insert({ ...row, published_at: r.intent === "publish" ? new Date().toISOString() : null });
      if (error) throw new UserError(error.message);
    }
    // Keep the library rating in step with the latest rated review.
    if (rating != null && r.entryId && r.syncRating !== "off") {
      await db.from("library_entries").update({ rating: ratingToStored(rating) }).eq("id", r.entryId);
    }
  });
}

export async function deleteReview(reviewId: string): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const { error } = await db.from("reviews").delete().eq("id", z.uuid().parse(reviewId));
    if (error) throw new UserError(error.message);
  });
}
