import { MEDIA_TYPES, MEDIA_TYPE_META, PRIORITIES, PRIORITY_LABELS, remainingMinutes, type MediaType, type Priority } from "@watchd/core";
import { BookMarked } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { QuickAdd } from "@/components/dashboard/quick-add";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth";
import { mediaHref } from "@/lib/media-key";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, formatMinutes } from "@/lib/user-data";
import { WatchlistBoard, type WatchItem } from "./watchlist-board";

export const metadata: Metadata = { title: "Watchlist" };

const SORTS = { priority: "Priority", added: "Date added", planned: "Planned start", time: "Shortest first", title: "Alphabetical" } as const;
type Sort = keyof typeof SORTS;

export default async function WatchlistPage({ searchParams }: PageProps<"/watchlist">) {
  if (!isSupabaseConfigured) return <EmptyState icon={BookMarked} title="Connect Supabase to use your watchlist" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  const user = await requireUser("/watchlist");
  const profile = await getOwnProfile(user.id);
  const sp = await searchParams;
  const type = MEDIA_TYPES.includes(sp.type as MediaType) ? (sp.type as MediaType) : "all";
  const priority = PRIORITIES.includes(sp.priority as Priority) ? (sp.priority as Priority) : "all";
  const sort: Sort = (Object.keys(SORTS) as Sort[]).includes(sp.sort as Sort) ? (sp.sort as Sort) : "priority";

  const db = await createClient();
  const rows = await fetchAll<any>((a, b) =>
    db
      .from("library_entries")
      .select("id, priority, queue_position, planned_start_on, notes, created_at, is_demo, progress, runtime_override_minutes, media:media_items!inner(id, type, title, poster_url, release_year, runtime_minutes, runtime_source, episode_count, page_count, chapter_count, media_external_ids(source, external_id))")
      .eq("user_id", user.id)
      .eq("status", "planned")
      .order("id")
      .range(a, b),
  );
  const PRI_ORDER: Record<string, number> = { very_high: 0, high: 1, medium: 2, low: 3, very_low: 4 };
  const all: WatchItem[] = rows.map((r) => {
    const minutes = remainingMinutes(r.media.type, r.media, r.progress, r.runtime_override_minutes);
    return {
      id: r.id,
      title: r.media.title,
      href: mediaHref(r.media.media_external_ids, r.media.id),
      posterUrl: r.media.poster_url,
      type: r.media.type,
      typeLabel: MEDIA_TYPE_META[r.media.type as MediaType].label,
      year: r.media.release_year,
      priority: r.priority,
      queuePosition: r.queue_position,
      plannedStartOn: r.planned_start_on,
      notes: r.notes,
      added: r.created_at.slice(0, 10),
      minutes,
      estimated: r.media.runtime_source === "estimated" && !r.runtime_override_minutes,
      length: r.media.type === "book" ? (r.media.page_count ? `${r.media.page_count} pages` : null) : r.media.type === "manga" ? (r.media.chapter_count ? `${r.media.chapter_count} chapters` : null) : null,
      isDemo: r.is_demo,
    };
  });
  const filtered = all.filter((i) => (type === "all" || i.type === type) && (priority === "all" || i.priority === priority));
  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case "added": return b.added.localeCompare(a.added);
      case "planned": return (a.plannedStartOn ?? "9999").localeCompare(b.plannedStartOn ?? "9999");
      case "time": return (a.minutes ?? Infinity) - (b.minutes ?? Infinity);
      case "title": return a.title.localeCompare(b.title);
      default: return (PRI_ORDER[a.priority ?? ""] ?? 5) - (PRI_ORDER[b.priority ?? ""] ?? 5) || b.added.localeCompare(a.added);
    }
  });
  const queue = all.filter((i) => i.queuePosition != null).sort((a, b) => a.queuePosition! - b.queuePosition!);
  const known = filtered.filter((i) => i.minutes != null);
  const totalMinutes = known.reduce((s, i) => s + i.minutes!, 0);

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ type, priority, sort, ...patch });
    for (const [k, v] of [...p]) if (v === "all" || (k === "sort" && v === "priority")) p.delete(k);
    return `/watchlist?${p}`;
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Watchlist / Reading List"
        description={
          <>
            {filtered.length} {filtered.length === 1 ? "title" : "titles"}
            {known.length > 0 && <> · about <strong className="font-medium text-foreground">{formatMinutes(totalMinutes)}</strong> to watch{known.length < filtered.filter((i) => i.type !== "book" && i.type !== "manga").length ? " (where runtimes are known)" : ""}</>}
          </>
        }
        actions={<QuickAdd variant="secondary" label="Add" />}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Media type" current={type} options={[{ key: "all", label: "All", href: qs({ type: "all" }) }, ...MEDIA_TYPES.map((t) => ({ key: t, label: MEDIA_TYPE_META[t].plural, href: qs({ type: t }) }))]} />
        <Segmented label="Priority" current={priority} options={[{ key: "all", label: "Any priority", href: qs({ priority: "all" }) }, ...PRIORITIES.map((p) => ({ key: p, label: PRIORITY_LABELS[p], href: qs({ priority: p }) }))]} />
        <Segmented label="Sort" current={sort} options={(Object.keys(SORTS) as Sort[]).map((k) => ({ key: k, label: SORTS[k], href: qs({ sort: k }) }))} />
      </div>
      {all.length === 0 ? (
        <EmptyState icon={BookMarked} title="Your watchlist is empty" description="Add titles as Plan to Watch or Plan to Read and they'll appear here, ready to prioritise." action={<Button asChild><Link href="/discover">Discover something</Link></Button>} />
      ) : (
        <WatchlistBoard queue={queue} items={sorted} dateFormat={profile?.date_format ?? "d MMM yyyy"} />
      )}
    </div>
  );
}
