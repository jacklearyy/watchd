import { MEDIA_TYPES, MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import { Heart } from "lucide-react";
import type { Metadata } from "next";
import { MediaTile } from "@/components/media/media-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader, SectionHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { mediaHref } from "@/lib/media-key";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/user-data";
import { FAVOURITE_CATEGORIES, loadFavourites } from "@/lib/favourites";
import { FavouritesEditor, type FavItem } from "./favourites-editor";

export const metadata: Metadata = { title: "Favourites" };

export default async function FavouritesPage() {
  if (!isSupabaseConfigured) return <EmptyState icon={Heart} title="Connect Supabase to pick favourites" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  const user = await requireUser("/favourites");
  const db = await createClient();
  const [favs, entries] = await Promise.all([
    loadFavourites(user.id),
    fetchAll<any>((a, b) => db.from("library_entries").select("id, is_favourite, rating, media:media_items!inner(id, type, title, poster_url, release_year, media_external_ids(source, external_id))").eq("user_id", user.id).order("rating", { ascending: false, nullsFirst: false }).range(a, b)),
  ]);
  const candidates = (t: MediaType): FavItem[] =>
    entries
      .filter((e) => e.media.type === t)
      .sort((a, b) => Number(b.is_favourite) - Number(a.is_favourite) || (b.rating ?? 0) - (a.rating ?? 0))
      .map((e) => ({ key: e.media.id, title: e.media.title, subtitle: e.media.release_year ? String(e.media.release_year) : null, imageUrl: e.media.poster_url, href: mediaHref(e.media.media_external_ids, e.media.id), ref: { mediaId: e.media.id }, starred: e.is_favourite }));
  const hearted = entries.filter((e) => e.is_favourite);

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <PageHeader title="Favourites" description="Feature your top five in each category on your profile. Drag or use the arrows to reorder." />
      {FAVOURITE_CATEGORIES.map((c) => (
        <section key={c.key}>
          <FavouritesEditor category={c.key} label={c.label} initial={favs.get(c.key) ?? []} candidates={MEDIA_TYPES.includes(c.key as MediaType) ? candidates(c.key as MediaType) : null} />
        </section>
      ))}
      <section>
        <SectionHeader title={`Everything you've hearted (${hearted.length})`} />
        {hearted.length ? (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-8">
            {hearted.map((e) => <li key={e.id}><MediaTile href={mediaHref(e.media.media_external_ids, e.media.id)} title={e.media.title} posterUrl={e.media.poster_url} subtitle={MEDIA_TYPE_META[e.media.type as MediaType].label} /></li>)}
          </ul>
        ) : (
          <p className="text-sm text-muted">Use the heart on any title&apos;s page to mark it as a favourite.</p>
        )}
      </section>
    </div>
  );
}
