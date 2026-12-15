"use server";

import { LIBRARY_STATUSES } from "@watchd/core";
import { getMediaDetails, isSource } from "@watchd/metadata";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { metadataConfig } from "@/lib/metadata";
import { upsertMedia } from "@/lib/media-store";
import { createClient } from "@/lib/supabase/server";

export type LibraryActionState = { error?: string; ok?: boolean };

const schema = z.object({
  source: z.string().refine(isSource),
  externalId: z.string().min(1).max(100),
  status: z.enum(LIBRARY_STATUSES),
});

/** Adds a media item to the user's library, or changes its status if already there. */
export async function saveToLibrary(_: LibraryActionState, form: FormData): Promise<LibraryActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in to add to your library." };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Something about that request wasn't valid." };
  const { source, externalId, status } = parsed.data;

  try {
    const details = await getMediaDetails(source as never, externalId, metadataConfig());
    const mediaId = await upsertMedia(details);
    const supabase = await createClient();
    const today = new Date().toISOString().slice(0, 10);
    const { data: existing } = await supabase
      .from("library_entries")
      .select("id, started_on, completed_on")
      .eq("media_id", mediaId)
      .maybeSingle();
    const dates = {
      started_on: existing?.started_on ?? (status === "in_progress" || status === "completed" ? today : null),
      completed_on: status === "completed" ? (existing?.completed_on ?? today) : (existing?.completed_on ?? null),
    };
    const { error } = existing
      ? await supabase.from("library_entries").update({ status, ...dates }).eq("id", existing.id)
      : await supabase.from("library_entries").insert({ user_id: user.id, media_id: mediaId, status, ...dates });
    if (error) return { error: error.message };
  } catch {
    return { error: "Couldn't save right now. Please try again." };
  }
  revalidatePath("/library");
  revalidatePath(`/media/${source}/${externalId}`);
  return { ok: true };
}

export async function removeFromLibrary(entryId: string) {
  const user = await getCurrentUser();
  if (!user || !z.uuid().safeParse(entryId).success) return;
  const supabase = await createClient();
  await supabase.from("library_entries").delete().eq("id", entryId);
  revalidatePath("/library");
}
