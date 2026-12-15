import "server-only";
import type { MediaDetails, Source } from "@watchd/metadata";
import { createAdminClient } from "./supabase/admin";

/** Insert or refresh a media item from external metadata; returns its id. */
export async function upsertMedia(d: MediaDetails): Promise<string> {
  const admin = createAdminClient();
  const row = {
    type: d.type,
    title: d.title,
    alt_titles: d.altTitles,
    synopsis: d.synopsis,
    poster_url: d.posterUrl,
    backdrop_url: d.backdropUrl,
    release_date: d.releaseDate,
    genres: d.genres,
    runtime_minutes: d.runtimeMinutes,
    runtime_source: d.runtimeMinutes ? (d.runtimeIsEstimate ? "estimated" : "confirmed") : null,
    episode_count: d.episodeCount,
    season_count: d.seasonCount,
    chapter_count: d.chapterCount,
    volume_count: d.volumeCount,
    page_count: d.pageCount,
    status: d.status,
    community_rating: d.communityRating,
    trailer_url: d.trailerUrl,
    credits: d.credits,
    fetched_at: new Date().toISOString(),
  };

  const existing = await findMediaId(d.source, d.externalId);
  if (existing) {
    const { error } = await admin.from("media_items").update(row).eq("id", existing);
    if (error) throw error;
    return existing;
  }
  const { data, error } = await admin.from("media_items").insert(row).select("id").single();
  if (error) throw error;
  const { error: idError } = await admin
    .from("media_external_ids")
    .insert({ media_id: data.id, source: d.source, external_id: d.externalId });
  if (idError) {
    // Another request created it first: keep theirs and drop ours.
    await admin.from("media_items").delete().eq("id", data.id);
    const winner = await findMediaId(d.source, d.externalId);
    if (!winner) throw idError;
    return winner;
  }
  return data.id;
}

export async function findMediaId(source: Source, externalId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("media_external_ids")
    .select("media_id")
    .eq("source", source)
    .eq("external_id", externalId)
    .maybeSingle();
  return data?.media_id ?? null;
}
