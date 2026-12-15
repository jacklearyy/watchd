import "server-only";
import { getMediaDetails, isSource, MetadataError, type MediaDetails } from "@watchd/metadata";
import { notFound } from "next/navigation";
import { z } from "zod";
import { metadataConfig } from "./metadata";
import { findMediaId, upsertMedia } from "./media-store";
import { createClient } from "./supabase/server";
import { isSupabaseConfigured } from "./supabase/config";
import type { MediaRow } from "./tracking";

export type MediaView = Omit<MediaDetails, "source"> & {
  source: MediaDetails["source"] | "manual";
  mediaId: string | null;
  isManual: boolean;
  createdBy: string | null;
  /** True when the external service failed and stored data is shown instead. */
  offline: boolean;
};

function fromRow(m: MediaRow & Record<string, any>, source: MediaView["source"], externalId: string, offline: boolean): MediaView {
  return {
    source,
    externalId,
    mediaId: m.id,
    isManual: m.is_manual,
    createdBy: m.created_by,
    offline,
    type: m.type,
    title: m.title,
    year: m.release_year,
    posterUrl: m.poster_url,
    synopsis: m.synopsis,
    altTitles: m.alt_titles ?? [],
    backdropUrl: m.backdrop_url,
    releaseDate: m.release_date,
    genres: m.genres ?? [],
    runtimeMinutes: m.runtime_minutes,
    runtimeIsEstimate: m.runtime_source === "estimated",
    seasonCount: m.season_count,
    episodeCount: m.episode_count,
    chapterCount: m.chapter_count,
    volumeCount: m.volume_count,
    pageCount: m.page_count,
    status: m.status,
    communityRating: m.community_rating != null ? Number(m.community_rating) : null,
    trailerUrl: m.trailer_url,
    credits: m.credits ?? [],
    country: m.country,
    nextRelease: m.next_release_on ? { date: m.next_release_on, label: m.next_release_label ?? "Release" } : null,
    related: m.extra?.related ?? [],
  };
}

/**
 * Load a media page. External titles are fetched live (cached by Next.js);
 * if the service is down, the stored copy is shown. Manual titles come from
 * the database. Stored metadata older than three days is refreshed.
 */
export async function loadMediaView(source: string, rawId: string): Promise<MediaView> {
  const externalId = decodeURIComponent(rawId);
  if (source === "manual") {
    if (!isSupabaseConfigured || !z.uuid().safeParse(externalId).success) notFound();
    const db = await createClient();
    const { data } = await db.from("media_items").select("*").eq("id", externalId).maybeSingle();
    if (!data) notFound();
    return fromRow(data as never, "manual", externalId, false);
  }
  if (!isSource(source)) notFound();
  const stored = isSupabaseConfigured ? await findMediaId(source, externalId).catch(() => null) : null;
  try {
    const d = await getMediaDetails(source, externalId, metadataConfig());
    if (stored) {
      const db = await createClient();
      const { data } = await db.from("media_items").select("fetched_at").eq("id", stored).maybeSingle();
      const age = data?.fetched_at ? Date.now() - new Date(data.fetched_at).getTime() : Infinity;
      if (age > 3 * 86_400_000) await upsertMedia(d).catch(() => undefined);
    }
    return { ...d, mediaId: stored, isManual: false, createdBy: null, offline: false };
  } catch (e) {
    if (stored) {
      const db = await createClient();
      const { data } = await db.from("media_items").select("*").eq("id", stored).maybeSingle();
      if (data) return fromRow(data as never, source, externalId, true);
    }
    if (e instanceof MetadataError && e.status === 404) notFound();
    throw e;
  }
}
