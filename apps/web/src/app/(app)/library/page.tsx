import {
  LIBRARY_STATUSES,
  MEDIA_TYPES,
  MEDIA_TYPE_META,
  genericStatusLabel,
  statusLabel,
  type LibraryStatus,
  type MediaType,
} from "@watchd/core";
import { Library as LibraryIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Poster } from "@/components/media/poster";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { removeFromLibrary } from "../media/actions";

export const metadata: Metadata = { title: "My Library" };

const PAGE_SIZE = 48;
const SORTS = {
  added: { label: "Recently added", column: "created_at", ascending: false, foreign: false },
  updated: { label: "Recently updated", column: "updated_at", ascending: false, foreign: false },
  completed: { label: "Recently completed", column: "completed_on", ascending: false, foreign: false },
  title: { label: "Alphabetical", column: "title", ascending: true, foreign: true },
  release: { label: "Release date", column: "release_date", ascending: false, foreign: true },
} as const;
type SortKey = keyof typeof SORTS;
const VIEWS = ["grid", "list", "table"] as const;

type Row = {
  id: string;
  status: LibraryStatus;
  progress: number;
  created_at: string;
  completed_on: string | null;
  media: {
    id: string;
    type: MediaType;
    title: string;
    poster_url: string | null;
    release_year: number | null;
    genres: string[];
    media_external_ids: { source: string; external_id: string }[];
  };
};

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export default async function LibraryPage({ searchParams }: PageProps<"/library">) {
  if (!isSupabaseConfigured) {
    return (
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">My Library</h1>
        <EmptyState icon={LibraryIcon} title="Connect Supabase to start your library" description="Your library is saved to your Supabase database. Add your keys to apps/web/.env.local, then sign in." />
      </div>
    );
  }
  await requireUser("/library");
  const sp = await searchParams;
  const type = pick(sp.type, ["all", ...MEDIA_TYPES] as const, "all");
  const status = pick(sp.status, ["all", ...LIBRARY_STATUSES] as const, "all");
  const sort = pick(sp.sort, Object.keys(SORTS) as SortKey[], "added");
  const view = pick(sp.view, VIEWS, "grid");
  const page = Math.max(1, Number.parseInt(String(sp.page ?? "1"), 10) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("library_entries")
    .select(
      "id, status, progress, created_at, completed_on, media:media_items!inner(id, type, title, poster_url, release_year, genres, media_external_ids(source, external_id))",
      { count: "exact" },
    );
  if (type !== "all") query = query.eq("media.type", type);
  if (status !== "all") query = query.eq("status", status);
  const s = SORTS[sort];
  query = s.foreign
    ? query.order(s.column, { ascending: s.ascending, referencedTable: "media_items", nullsFirst: false })
    : query.order(s.column, { ascending: s.ascending, nullsFirst: false });
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await query.range(from, from + PAGE_SIZE - 1);
  const rows = (data ?? []) as unknown as Row[];
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  const href = (patch: Record<string, string | number>) => {
    const next = new URLSearchParams({ type, status, sort, view, page: String(page), ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, String(v)])) });
    if (!("page" in patch)) next.set("page", "1");
    return `/library?${next}`;
  };
  const mediaHref = (r: Row) => {
    const ext = r.media.media_external_ids[0];
    return ext ? `/media/${ext.source}/${encodeURIComponent(ext.external_id)}` : "#";
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Library</h1>
          <p className="text-sm text-muted">{count ?? 0} {count === 1 ? "title" : "titles"}</p>
        </div>
        <div className="flex gap-1 rounded-lg border border-border p-1" role="group" aria-label="View">
          {VIEWS.map((v) => (
            <Link key={v} href={href({ view: v })} aria-current={v === view ? "true" : undefined} className={cn("rounded-md px-3 py-1 text-xs capitalize", v === view ? "bg-surface-raised text-foreground" : "text-muted hover:text-foreground")}>
              {v}
            </Link>
          ))}
        </div>
      </div>

      <form className="flex flex-wrap gap-2" action="/library">
        <input type="hidden" name="view" value={view} />
        <select name="type" defaultValue={type} aria-label="Media type" className="h-9 rounded-lg border border-border bg-surface px-3 text-sm">
          <option value="all">All types</option>
          {MEDIA_TYPES.map((t) => <option key={t} value={t}>{MEDIA_TYPE_META[t].plural}</option>)}
        </select>
        <select name="status" defaultValue={status} aria-label="Status" className="h-9 rounded-lg border border-border bg-surface px-3 text-sm">
          <option value="all">All statuses</option>
          {LIBRARY_STATUSES.map((st) => <option key={st} value={st}>{type === "all" ? genericStatusLabel(st) : statusLabel(st, type)}</option>)}
        </select>
        <select name="sort" defaultValue={sort} aria-label="Sort" className="h-9 rounded-lg border border-border bg-surface px-3 text-sm">
          {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
        </select>
        <Button type="submit" variant="secondary">Apply</Button>
      </form>

      {error ? (
        <EmptyState icon={LibraryIcon} title="Couldn't load your library" description={error.message} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={LibraryIcon}
          title={type === "all" && status === "all" ? "Your library is empty" : "Nothing matches these filters"}
          description="Search for a movie, show, anime, book or manga and add it to your library."
          action={<Button asChild><Link href="/discover">Discover</Link></Button>}
        />
      ) : view === "grid" ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={mediaHref(r)} className="group block space-y-1.5">
                <Poster src={r.media.poster_url} alt={r.media.title} className="transition-transform group-hover:-translate-y-0.5" />
                <p className="line-clamp-2 text-sm font-medium leading-tight">{r.media.title}</p>
                <p className="text-xs text-muted">{statusLabel(r.status, r.media.type)}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : view === "list" ? (
        <ul className="divide-y divide-border rounded-[var(--radius-card)] border border-border bg-surface">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-4 p-3">
              <Link href={mediaHref(r)} className="w-12 shrink-0"><Poster src={r.media.poster_url} alt={r.media.title} /></Link>
              <div className="min-w-0 flex-1">
                <Link href={mediaHref(r)} className="block truncate font-medium hover:underline">{r.media.title}</Link>
                <p className="text-xs text-muted">
                  {MEDIA_TYPE_META[r.media.type].label} · {r.media.release_year ?? "Year unknown"} · {r.media.genres.slice(0, 3).join(", ")}
                </p>
              </div>
              <span className="hidden text-sm text-muted sm:block">{statusLabel(r.status, r.media.type)}</span>
              <form action={removeFromLibrary.bind(null, r.id)}>
                <Button type="submit" variant="ghost" size="sm" aria-label={`Remove ${r.media.title}`}>Remove</Button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface-raised text-left text-xs text-muted">
              <tr><th className="px-3 py-2 font-medium">Title</th><th className="px-3 py-2 font-medium">Type</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Year</th><th className="px-3 py-2 font-medium">Added</th><th className="px-3 py-2"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2"><Link href={mediaHref(r)} className="hover:underline">{r.media.title}</Link></td>
                  <td className="px-3 py-2 text-muted">{MEDIA_TYPE_META[r.media.type].label}</td>
                  <td className="px-3 py-2">{statusLabel(r.status, r.media.type)}</td>
                  <td className="px-3 py-2 text-muted">{r.media.release_year ?? "–"}</td>
                  <td className="px-3 py-2 text-muted">{new Date(r.created_at).toLocaleDateString("en-AU")}</td>
                  <td className="px-3 py-2 text-right">
                    <form action={removeFromLibrary.bind(null, r.id)}><Button type="submit" variant="ghost" size="sm" aria-label={`Remove ${r.media.title}`}>Remove</Button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
