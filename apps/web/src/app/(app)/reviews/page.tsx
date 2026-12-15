import { MEDIA_TYPES, MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import { Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Poster } from "@/components/media/poster";
import { DemoBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { LinkTabs, Segmented } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth";
import { mediaHref } from "@/lib/media-key";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/user-data";
import { ReviewItem } from "./review-item";

export const metadata: Metadata = { title: "Reviews" };

export default async function ReviewsPage({ searchParams }: PageProps<"/reviews">) {
  if (!isSupabaseConfigured) return <EmptyState icon={Star} title="Connect Supabase to write reviews" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  const user = await requireUser("/reviews");
  const profile = await getOwnProfile(user.id);
  const sp = await searchParams;
  const tab = sp.tab === "drafts" ? "drafts" : sp.tab === "unreviewed" ? "unreviewed" : "published";
  const type = MEDIA_TYPES.includes(sp.type as MediaType) ? (sp.type as MediaType) : "all";
  const sort = sp.sort === "oldest" || sp.sort === "rating" ? sp.sort : "newest";
  const db = await createClient();

  const reviews = await fetchAll<any>((a, b) =>
    db
      .from("reviews")
      .select("*, media:media_items!inner(id, type, title, poster_url, release_year, media_external_ids(source, external_id))")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .range(a, b),
  );
  const reviewedMedia = new Set(reviews.map((r) => r.media_id));
  const byTab = reviews.filter((r) => (tab === "drafts" ? !r.published_at : r.published_at) && (type === "all" || r.media.type === type));
  byTab.sort((a, b) =>
    sort === "oldest" ? (a.published_at ?? a.created_at).localeCompare(b.published_at ?? b.created_at) : sort === "rating" ? (b.rating ?? 0) - (a.rating ?? 0) : (b.published_at ?? b.created_at).localeCompare(a.published_at ?? a.created_at),
  );

  let unreviewed: any[] = [];
  if (tab === "unreviewed") {
    const rows = await fetchAll<any>((a, b) =>
      db.from("library_entries").select("id, media_id, rating, completed_on, media:media_items!inner(id, type, title, poster_url, media_external_ids(source, external_id))").eq("user_id", user.id).eq("status", "completed").order("completed_on", { ascending: false, nullsFirst: false }).range(a, b),
    );
    unreviewed = rows.filter((r) => !reviewedMedia.has(r.media_id) && (type === "all" || r.media.type === type));
  }

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ tab, type, sort, ...patch });
    if (p.get("type") === "all") p.delete("type");
    return `/reviews?${p}`;
  };
  const published = reviews.filter((r) => r.published_at).length;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title="Reviews" description={`${published} published · ${reviews.length - published} drafts`} />
      <LinkTabs label="Review sections" current={tab} tabs={[
        { key: "published", label: "Published", href: qs({ tab: "published" }) },
        { key: "drafts", label: "Drafts", href: qs({ tab: "drafts" }) },
        { key: "unreviewed", label: "Completed, not reviewed", href: qs({ tab: "unreviewed" }) },
      ]} />
      <div className="flex flex-wrap gap-2">
        <Segmented label="Media type" current={type} options={[{ key: "all", label: "All", href: qs({ type: "all" }) }, ...MEDIA_TYPES.map((t) => ({ key: t, label: MEDIA_TYPE_META[t].plural, href: qs({ type: t }) }))]} />
        {tab !== "unreviewed" && <Segmented label="Sort" current={sort} options={[{ key: "newest", label: "Newest", href: qs({ sort: "newest" }) }, { key: "oldest", label: "Oldest", href: qs({ sort: "oldest" }) }, { key: "rating", label: "Highest rated", href: qs({ sort: "rating" }) }]} />}
      </div>

      {tab === "unreviewed" ? (
        unreviewed.length === 0 ? (
          <EmptyState icon={Star} title="All caught up" description="Everything you've completed has a review." />
        ) : (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {unreviewed.map((r) => (
              <li key={r.id} className="space-y-1.5">
                <Link href={mediaHref(r.media.media_external_ids, r.media.id)} className="block"><Poster src={r.media.poster_url} alt={r.media.title} /></Link>
                <p className="line-clamp-1 text-sm font-medium">{r.media.title}</p>
                <Button asChild size="sm" variant="secondary" className="w-full"><Link href={`${mediaHref(r.media.media_external_ids, r.media.id)}#reviews`}>Review</Link></Button>
              </li>
            ))}
          </ul>
        )
      ) : byTab.length === 0 ? (
        <EmptyState icon={Star} title={tab === "drafts" ? "No drafts" : "No reviews yet"} description="Open any title in your library and choose “Write a review”. Ratings without words count too." />
      ) : (
        <ul className="space-y-4">
          {byTab.map((r) => (
            <li key={r.id} className="flex gap-4">
              <Link href={mediaHref(r.media.media_external_ids, r.media.id)} className="w-20 shrink-0 sm:w-24"><Poster src={r.media.poster_url} alt={r.media.title} /></Link>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <Link href={mediaHref(r.media.media_external_ids, r.media.id)} className="font-semibold hover:underline">{r.media.title}</Link>
                  <span className="text-sm text-muted">{r.media.release_year}</span>
                  {r.is_demo && <DemoBadge />}
                </div>
                <ReviewItem review={r} mediaId={r.media.id} entryId={r.library_entry_id} dateFormat={profile?.date_format ?? "d MMM yyyy"} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
