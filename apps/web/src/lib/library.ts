import "server-only";
import type { LibraryStatus } from "@watchd/core";
import { getMediaDetails, type Source } from "@watchd/metadata";
import type { SupabaseClient } from "@supabase/supabase-js";
import { metadataConfig } from "./metadata";
import { upsertMedia } from "./media-store";

/**
 * Adds a title to a user's library, or updates its status. `supabase` must be
 * authenticated as that user so RLS applies to the library write.
 */
export async function saveLibraryEntry(
  supabase: SupabaseClient,
  userId: string,
  source: Source,
  externalId: string,
  status: LibraryStatus,
): Promise<{ error?: string }> {
  const details = await getMediaDetails(source, externalId, metadataConfig());
  const mediaId = await upsertMedia(details);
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
    : await supabase.from("library_entries").insert({ user_id: userId, media_id: mediaId, status, ...dates });
  return error ? { error: error.message } : {};
}
