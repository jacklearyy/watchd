import { LIBRARY_STATUSES, MEDIA_TYPES, MEDIA_TYPE_META, PRIORITIES, PRIORITY_LABELS, genericStatusLabel, statusLabel, storedToRating, progressPercent, progressTotal } from "@watchd/core";
import { Library as LibraryIcon, SlidersHorizontal } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { QuickAdd } from "@/components/dashboard/quick-add";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth";
import { mediaHref } from "@/lib/media-key";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { LibraryView, type LibraryItem } from "./library-view";

export const metadata: Metadata = { title: "My Library" };

const PAGE_SIZE = 48;
const SORTS = {
  added: { label: "Recently added", column: "created_at", ascending: false, foreign: false },
  updated: { label: "Recently updated", column: "updated_at", ascending: false, foreign: false },
  completed: { label: "Recently completed", column: "completed_on", ascending: false, foreign: false },
  title: { label: "Alphabetical", column: "title", ascending: true, foreign: true },
  rating_desc: { label: "Highest rated", column: "rating", ascending: false, foreign: false },
  rating_asc: { label: "Lowest rated", column: "rating", ascending: true, foreign: false },
  release: { label: "Release date", column: "release_date", ascending: false, foreign: true },
  runtime: { label: "Runtime", column: "runtime_minutes", ascending: false, foreign: true },
  priority: { label: "Priority", column: "priority", ascending: true, foreign: false },
  progress: { label: "Progress", column: "progress", ascending: false, foreign: false },
} as const;
type SortKey = keyof typeof SORTS;
const VIEWS = ["grid", "list", "table"] as const;

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}
const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export default async function LibraryPage({ searchParams }: PageProps<"/library">) {
  if (!isSupabaseConfigured) {
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeader title="My Library" />
        <EmptyState icon={LibraryIcon} title="Connect Supabase to start your library" description="Your library is saved to your Supabase database. Add your keys to apps/web/.env.local, then sign in." />
      </div>
    );
  }
  const user = await requireUser("/library");
  const profile = await getOwnProfile(user.id);
  const sp = await searchParams;
  const f = {
    type: pick(sp.type, ["all", ...MEDIA_TYPES] as const, "all"),
    status: pick(sp.status, ["all", ...LIBRARY_STATUSES] as const, "all"),
    priority: pick(sp.priority, ["all", "none", ...PRIORITIES] as const, "all"),
    favourite: pick(sp.favourite, ["all", "yes"] as const, "all"),
    reviewed: pick(sp.reviewed, ["all", "yes", "no"] as const, "all"),
    genre: str(sp.genre),
    tag: str(sp.tag).toLowerCase(),
    minRating: str(sp.minRating),
    maxRating: str(sp.maxRating),
    year: str(sp.year),
    addedFrom: date(sp.addedFrom),
    addedTo: date(sp.addedTo),
    completedFrom: date(sp.completedFrom),
    completedTo: date(sp.completedTo),
    sort: pick(sp.sort, Object.keys(SORTS) as SortKey[], "added"),
    view: pick(sp.view, VIEWS, profile?.default_library_view ?? "grid"),
  };
  const page = Math.max(1, Number.parseInt(String(sp.page ?? "1"), 10) || 1);

  const db = await createClient();
  let reviewedIds: string[] | null = null;
  if (f.reviewed !== "all") {
    const { data } = await db.from("reviews").select("media_id").eq("user_id", user.id);
    reviewedIds = [...new Set((data ?? []).map((r) => r.media_id as string))];
  }

  let query = db
    .from("library_entries")
    .select(
      "id, status, progress, rating, priority, tags, is_favourite, is_demo, created_at, completed_on, media:media_items!inner(id, type, title, poster_url, release_year, genres, runtime_minutes, episode_count, chapter_count, page_count, media_external_ids(source, external_id))",
      { count: "exact" },
    )
    .eq("user_id", user.id);
  if (f.type !== "all") query = query.eq("media.type", f.type);
  if (f.status !== "all") query = query.eq("status", f.status);
  if (f.priority === "none") query = query.is("priority", null);
  else if (f.priority !== "all") query = query.eq("priority", f.priority);
  if (f.favourite === "yes") query = query.eq("is_favourite", true);
  if (f.genre) query = query.contains("media.genres", [f.genre]);
  if (f.tag) query = query.contains("tags", [f.tag]);
  const minR = Number(f.minRating), maxR = Number(f.maxRating);
  if (f.minRating && minR >= 1) query = query.gte("rating", minR * 2);
  if (f.maxRating && maxR >= 1) query = query.lte("rating", maxR * 2);
  if (/^\d{4}$/.test(f.year)) query = query.eq("media.release_year", Number(f.year));
  else if (/^\d{4}s$/.test(f.year)) query = query.gte("media.release_year", Number(f.year.slice(0, 4))).lte("media.release_year", Number(f.year.slice(0, 4)) + 9);
  if (f.addedFrom) query = query.gte("created_at", f.addedFrom);
  if (f.addedTo) query = query.lte("created_at", `${f.addedTo}T23:59:59`);
  if (f.completedFrom) query = query.gte("completed_on", f.completedFrom);
  if (f.completedTo) query = query.lte("completed_on", f.completedTo);
  if (reviewedIds) {
    if (f.reviewed === "yes") query = query.in("media_id", reviewedIds.length ? reviewedIds : ["00000000-0000-0000-0000-000000000000"]);
    else if (reviewedIds.length) query = query.not("media_id", "in", `(${reviewedIds.join(",")})`);
  }
  const s = SORTS[f.sort];
  query = s.foreign
    ? query.order(s.column, { ascending: s.ascending, referencedTable: "media_items", nullsFirst: false })
    : query.order(s.column, { ascending: s.ascending, nullsFirst: false });
  query = query.order("created_at", { ascending: false });
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await query.range(from, from + PAGE_SIZE - 1);

  // Filter options come from the user's own data.
  const { data: facetRows } = await db.from("library_entries").select("tags, media:media_items!inner(genres)").eq("user_id", user.id).limit(5000);
  const genres = [...new Set((facetRows ?? []).flatMap((r: any) => r.media.genres as string[]))].sort();
  const tags = [...new Set((facetRows ?? []).flatMap((r: any) => r.tags as string[]))].sort();

  const items: LibraryItem[] = ((data ?? []) as any[]).map((r) => {
    const total = progressTotal(r.media.type, r.media);
    return {
      id: r.id,
      href: mediaHref(r.media.media_external_ids, r.media.id),
      title: r.media.title,
      posterUrl: r.media.poster_url,
      type: r.media.type,
      typeLabel: MEDIA_TYPE_META[r.media.type as keyof typeof MEDIA_TYPE_META].label,
      statusLabel: statusLabel(r.status, r.media.type),
      year: r.media.release_year,
      genres: r.media.genres.slice(0, 3),
      rating: r.rating == null ? null : storedToRating(r.rating),
      priority: r.priority ? PRIORITY_LABELS[r.priority as keyof typeof PRIORITY_LABELS] : null,
      progressPct: MEDIA_TYPE_META[r.media.type as keyof typeof MEDIA_TYPE_META].unit ? progressPercent(r.progress, total) : null,
      progressText: MEDIA_TYPE_META[r.media.type as keyof typeof MEDIA_TYPE_META].unit ? `${r.progress}${total ? `/${total}` : ""}` : null,
      isFavourite: r.is_favourite,
      isDemo: r.is_demo,
      tags: r.tags,
      added: r.created_at.slice(0, 10),
      completed: r.completed_on,
      runtime: r.media.runtime_minutes,
    };
  });
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const base = Object.fromEntries(Object.entries({ ...f, page: String(page) }).filter(([, v]) => v !== "" && v !== "all"));
  const href = (patch: Record<string, string | number>) => {
    const next = new URLSearchParams({ ...base, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, String(v)])) } as Record<string, string>);
    if (!("page" in patch)) next.delete("page");
    return `/library?${next}`;
  };
  const advancedActive = [f.priority !== "all", f.favourite !== "all", f.reviewed !== "all", f.genre, f.tag, f.minRating, f.maxRating, f.year, f.addedFrom, f.addedTo, f.completedFrom, f.completedTo].some(Boolean);
  const anyFilter = advancedActive || f.type !== "all" || f.status !== "all";

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="My Library"
        description={`${(count ?? 0).toLocaleString("en-AU")} ${count === 1 ? "title" : "titles"}${anyFilter ? " match these filters" : ""}`}
        actions={
          <>
            <Segmented label="View" current={f.view} options={VIEWS.map((v) => ({ key: v, label: v === "grid" ? "Posters" : v === "list" ? "List" : "Table", href: href({ view: v }) }))} />
            <QuickAdd variant="secondary" label="Add" />
            <Button asChild variant="ghost" size="sm"><Link href="/media/new">Manual entry</Link></Button>
            <Button asChild variant="ghost" size="sm"><Link href="/import">Import</Link></Button>
          </>
        }
      />

      <form className="space-y-3" action="/library">
        <input type="hidden" name="view" value={f.view} />
        <div className="flex flex-wrap gap-2">
          <Select name="type" defaultValue={f.type} aria-label="Media type" className="w-auto">
            <option value="all">All types</option>
            {MEDIA_TYPES.map((t) => <option key={t} value={t}>{MEDIA_TYPE_META[t].plural}</option>)}
          </Select>
          <Select name="status" defaultValue={f.status} aria-label="Status" className="w-auto">
            <option value="all">All statuses</option>
            {LIBRARY_STATUSES.map((st) => <option key={st} value={st}>{f.type === "all" ? genericStatusLabel(st) : statusLabel(st, f.type)}</option>)}
          </Select>
          <Select name="sort" defaultValue={f.sort} aria-label="Sort" className="w-auto">
            {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
          </Select>
          <Button type="submit" variant="secondary">Apply</Button>
          {anyFilter && <Button asChild variant="ghost"><Link href={`/library?view=${f.view}`}>Clear filters</Link></Button>}
        </div>
        <details open={advancedActive} className="rounded-[var(--radius-card)] border border-border bg-surface">
          <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-2.5 text-sm text-muted hover:text-foreground">
            <SlidersHorizontal className="size-4" aria-hidden /> More filters
          </summary>
          <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-xs text-muted">Genre
              <Select name="genre" defaultValue={f.genre}><option value="">Any genre</option>{genres.map((g) => <option key={g} value={g}>{g}</option>)}</Select>
            </label>
            <label className="space-y-1 text-xs text-muted">Tag
              <Select name="tag" defaultValue={f.tag}><option value="">Any tag</option>{tags.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
            </label>
            <label className="space-y-1 text-xs text-muted">Priority
              <Select name="priority" defaultValue={f.priority}><option value="all">Any priority</option><option value="none">No priority</option>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}</Select>
            </label>
            <label className="space-y-1 text-xs text-muted">Reviewed
              <Select name="reviewed" defaultValue={f.reviewed}><option value="all">Reviewed or not</option><option value="yes">Reviewed</option><option value="no">Not reviewed</option></Select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs text-muted">Min rating<Input name="minRating" type="number" min={1} max={10} step={0.5} defaultValue={f.minRating} /></label>
              <label className="space-y-1 text-xs text-muted">Max rating<Input name="maxRating" type="number" min={1} max={10} step={0.5} defaultValue={f.maxRating} /></label>
            </div>
            <label className="space-y-1 text-xs text-muted">Release year or decade<Input name="year" placeholder="1999 or 1990s" defaultValue={f.year} /></label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="favourite" value="yes" defaultChecked={f.favourite === "yes"} className="size-4 accent-[var(--accent)]" /> Favourites only</label>
            <div />
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs text-muted">Added from<Input name="addedFrom" type="date" defaultValue={f.addedFrom} /></label>
              <label className="space-y-1 text-xs text-muted">to<Input name="addedTo" type="date" defaultValue={f.addedTo} /></label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs text-muted">Completed from<Input name="completedFrom" type="date" defaultValue={f.completedFrom} /></label>
              <label className="space-y-1 text-xs text-muted">to<Input name="completedTo" type="date" defaultValue={f.completedTo} /></label>
            </div>
          </div>
        </details>
      </form>

      {error ? (
        <EmptyState icon={LibraryIcon} title="Couldn't load your library" description={error.message} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={LibraryIcon}
          title={anyFilter ? "Nothing matches these filters" : "Your library is empty"}
          description="Search for a movie, show, anime, book or manga and add it to your library, or import from another service."
          action={<div className="flex gap-2"><Button asChild><Link href="/discover">Discover</Link></Button><Button asChild variant="secondary"><Link href="/import">Import</Link></Button></div>}
        />
      ) : (
        <LibraryView items={items} view={f.view} />
      )}

      {totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          {page > 1 && <Link href={href({ page: page - 1 })} className="text-accent hover:underline">Previous</Link>}
          <span className="text-muted">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={href({ page: page + 1 })} className="text-accent hover:underline">Next</Link>}
        </nav>
      )}
    </div>
  );
}
