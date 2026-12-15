"use server";

import { isSource, type Source } from "@watchd/metadata";
import { redirect } from "next/navigation";
import { z } from "zod";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { resolveMediaId } from "@/lib/library";

const listSchema = z.object({
  name: z.string().trim().min(1, "Give the list a name.").max(120),
  description: z.string().max(2000).optional(),
  is_ranked: z.string().optional(),
  visibility: z.enum(["public", "private"]),
});

const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Create or update a list (name, description, ranking, visibility and an optional cover image). */
export async function saveList(_: ActionResult, form: FormData): Promise<ActionResult> {
  const res = await runAction(async ({ db, user }) => {
    const p = listSchema.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
    if (!p.success) throw new UserError(p.error.issues[0]?.message ?? "Check the list.");
    const row: Record<string, unknown> = {
      name: p.data.name,
      description: p.data.description?.trim() || null,
      is_ranked: p.data.is_ranked === "on",
      visibility: p.data.visibility,
    };
    const cover = form.get("cover");
    if (cover instanceof File && cover.size > 0) {
      if (cover.size > MAX_IMAGE) throw new UserError("Cover images must be 5 MB or smaller.");
      if (!IMAGE_TYPES.includes(cover.type)) throw new UserError("Cover images must be JPEG, PNG or WebP.");
      const path = `${user.id}/list-${Date.now()}.${cover.type.split("/")[1]}`;
      const { error } = await db.storage.from("list-covers").upload(path, cover, { contentType: cover.type });
      if (error) throw new UserError(`Upload failed: ${error.message}`);
      row.cover_path = path;
    }
    const listId = form.get("id");
    if (typeof listId === "string" && listId) {
      const { error } = await db.from("lists").update(row).eq("id", z.uuid().parse(listId));
      if (error) throw new UserError(error.message);
      return listId;
    }
    const { data, error } = await db.from("lists").insert({ ...row, user_id: user.id }).select("id").single();
    if (error) throw new UserError(error.message);
    return data.id as string;
  });
  if (res.ok && res.data && !form.get("id")) redirect(`/lists/${res.data}`);
  return res;
}

export async function deleteList(listId: string): Promise<ActionResult> {
  const res = await runAction(async ({ db }) => {
    const { error } = await db.from("lists").delete().eq("id", z.uuid().parse(listId));
    if (error) throw new UserError(error.message);
  });
  if (res.ok) redirect("/lists");
  return res;
}

/** Add a title to a list by media id or by its source address. */
export async function addToList(listId: string, media: { mediaId?: string; source?: string; externalId?: string }): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    let mediaId = media.mediaId;
    if (!mediaId && media.source && media.externalId) {
      if (!(isSource(media.source) || media.source === "manual")) throw new UserError("Unknown media source.");
      mediaId = await resolveMediaId(media.source as Source | "manual", media.externalId);
    }
    if (!mediaId) throw new UserError("Pick a title to add.");
    const lid = z.uuid().parse(listId);
    const { data: last } = await db.from("list_items").select("position").eq("list_id", lid).order("position", { ascending: false }).limit(1);
    const { error } = await db.from("list_items").insert({ list_id: lid, media_id: mediaId, position: (last?.[0]?.position ?? 0) + 1 });
    if (error) throw new UserError(error.code === "23505" ? "That title is already on this list." : error.message);
  });
}

export async function removeFromList(itemId: string): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const { error } = await db.from("list_items").delete().eq("id", z.uuid().parse(itemId));
    if (error) throw new UserError(error.message);
  });
}

export async function reorderList(listId: string, itemIds: string[]): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const ids = z.array(z.uuid()).max(2000).parse(itemIds);
    z.uuid().parse(listId);
    await Promise.all(ids.map((itemId, i) => db.from("list_items").update({ position: i + 1 }).eq("id", itemId).eq("list_id", listId)));
  });
}

export async function setListItemNote(itemId: string, note: string): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const { error } = await db.from("list_items").update({ note: note.trim().slice(0, 1000) || null }).eq("id", z.uuid().parse(itemId));
    if (error) throw new UserError(error.message);
  });
}
