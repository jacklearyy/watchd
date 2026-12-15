"use server";

import { LIBRARY_STATUSES } from "@watchd/core";
import { isSource, type Source } from "@watchd/metadata";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { saveLibraryEntry } from "@/lib/library";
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
    const supabase = await createClient();
    const { error } = await saveLibraryEntry(supabase, user.id, source as Source, externalId, status);
    if (error) return { error };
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
