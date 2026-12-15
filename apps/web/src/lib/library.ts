import "server-only";
import type { LibraryStatus } from "@watchd/core";
import { getMediaDetails, type Source } from "@watchd/metadata";
import type { SupabaseClient } from "@supabase/supabase-js";
import { metadataConfig } from "./metadata";
import { findMediaId, upsertMedia } from "./media-store";
import { ensureEntry, loadEntry, prepareEpisodes, setStatus } from "./tracking";
import { userToday } from "./today";

/** Resolve a media address to a stored media id, fetching and storing metadata if needed. */
export async function resolveMediaId(source: Source | "manual", externalId: string): Promise<string> {
  if (source === "manual") return externalId;
  const existing = await findMediaId(source, externalId);
  if (existing) return existing;
  const details = await getMediaDetails(source, externalId, metadataConfig());
  return upsertMedia(details);
}

/**
 * Adds a title to a user's library, or updates its status. `supabase` must be
 * authenticated as that user so RLS applies to the library write.
 */
export async function saveLibraryEntry(
  supabase: SupabaseClient,
  userId: string,
  source: Source | "manual",
  externalId: string,
  status: LibraryStatus,
  date?: string,
): Promise<{ error?: string; entryId?: string }> {
  const mediaId = await resolveMediaId(source, externalId);
  const { id, created } = await ensureEntry(supabase, userId, mediaId);
  if (created) await prepareEpisodes(supabase, id).catch(() => undefined);
  const entry = await loadEntry(supabase, id);
  await setStatus(supabase, entry, status, date ?? (await userToday()));
  return { entryId: id };
}
