import "server-only";
import { getTmdbEpisodes, type MediaDetails, type Source } from "@watchd/metadata";
import { metadataConfig } from "./metadata";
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
    country: d.country ?? null,
    next_release_on: d.nextRelease?.date ?? null,
    next_release_label: d.nextRelease?.label ?? null,
    extra: { related: d.related ?? [] },
    fetched_at: new Date().toISOString(),
  };

  const existing = await findMediaId(d.source, d.externalId);
  if (existing) {
    const { error } = await admin.from("media_items").update(row).eq("id", existing);
    if (error) throw error;
    await syncEpisodes(existing, d).catch(() => undefined);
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
  await syncEpisodes(data.id, d).catch(() => undefined);
  return data.id;
}

/**
 * Store per-episode rows so episode checklists and watch time use real
 * runtimes. TMDB gives every episode with its runtime; AniList gives an
 * episode count and a confirmed per-episode duration. Existing rows are kept
 * (watched episodes reference them) and only new or changed details are written.
 */
export async function syncEpisodes(mediaId: string, d: MediaDetails) {
  if (d.type !== "tv" && d.type !== "anime") return;
  const admin = createAdminClient();
  let episodes: { season_number: number; episode_number: number; title: string | null; air_date: string | null; runtime_minutes: number | null; runtime_source: string | null }[] = [];
  if (d.source === "tmdb" && d.seasonCount) {
    const cfg = metadataConfig();
    if (!cfg.tmdbToken) return;
    const eps = await getTmdbEpisodes(d.externalId, d.seasonCount, cfg.tmdbToken, cfg);
    episodes = eps
      .filter((e) => e.season > 0)
      .map((e) => ({
        season_number: e.season,
        episode_number: e.episode,
        title: e.title,
        air_date: e.airDate,
        runtime_minutes: e.runtimeMinutes ?? d.runtimeMinutes,
        runtime_source: e.runtimeMinutes ? "confirmed" : d.runtimeMinutes ? "estimated" : null,
      }));
  } else if (d.episodeCount) {
    episodes = Array.from({ length: Math.min(d.episodeCount, 5000) }, (_, i) => ({
      season_number: 1,
      episode_number: i + 1,
      title: null,
      air_date: null,
      runtime_minutes: d.runtimeMinutes,
      runtime_source: d.runtimeMinutes ? (d.runtimeIsEstimate ? "estimated" : "confirmed") : null,
    }));
  }
  if (episodes.length === 0) return;
  for (let i = 0; i < episodes.length; i += 500) {
    const chunk = episodes.slice(i, i + 500).map((e) => ({ ...e, media_id: mediaId }));
    const { error } = await admin.from("media_episodes").upsert(chunk, { onConflict: "media_id,season_number,episode_number" });
    if (error) throw error;
  }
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
