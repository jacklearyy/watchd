import "server-only";
import { MEDIA_TYPES, MEDIA_TYPE_META } from "@watchd/core";
import type { FavItem } from "@/app/(app)/favourites/favourites-editor";
import { mediaHref } from "./media-key";
import { createClient } from "./supabase/server";

export const FAVOURITE_CATEGORIES = [
  ...MEDIA_TYPES.map((t) => ({ key: t as string, label: `Favourite ${MEDIA_TYPE_META[t].plural.toLowerCase()}` })),
  { key: "song", label: "Favourite songs" },
  { key: "album", label: "Favourite albums" },
  { key: "artist", label: "Favourite artists" },
];

export async function loadFavourites(userId: string) {
  const db = await createClient();
  const { data } = await db
    .from("favourites")
    .select("id, category, position, music, media:media_items(id, type, title, poster_url, release_year, media_external_ids(source, external_id))")
    .eq("user_id", userId)
    .order("position");
  const by = new Map<string, FavItem[]>();
  for (const f of (data ?? []) as any[]) {
    const item: FavItem = f.media
      ? { key: f.media.id, title: f.media.title, subtitle: f.media.release_year ? String(f.media.release_year) : null, imageUrl: f.media.poster_url, href: mediaHref(f.media.media_external_ids, f.media.id), ref: { mediaId: f.media.id } }
      : { key: f.music.mbid || f.music.title, title: f.music.title, subtitle: [f.music.artist, f.music.year].filter(Boolean).join(" · ") || null, imageUrl: f.music.coverUrl, href: null, ref: { music: f.music } };
    by.set(f.category, [...(by.get(f.category) ?? []), item]);
  }
  return by;
}

