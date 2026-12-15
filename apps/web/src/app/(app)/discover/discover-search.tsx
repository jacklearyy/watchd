"use client";

import { MEDIA_TYPES, MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import type { MediaSummary } from "@watchd/metadata";
import { SearchX, Search as SearchIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Poster } from "@/components/media/poster";
import { EmptyState } from "@/components/ui/empty-state";
import { PosterGridSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type AllResults = {
  library: { title: string; type: MediaType; year: number | null; posterUrl: string | null; status: string; href: string }[];
  groups: Partial<Record<MediaType, MediaSummary[]>>;
  errors: Partial<Record<MediaType, string>>;
};

function NoResults() {
  return (
    <EmptyState
      icon={SearchX}
      title="No results"
      description="Try another spelling or media type, or add it yourself."
      action={<Link href="/media/new" className="text-sm text-accent hover:underline">Add a title manually</Link>}
    />
  );
}

function ResultTile({ href, title, posterUrl, sub }: { href: string; title: string; posterUrl: string | null; sub: string }) {
  return (
    <Link href={href} className="group block space-y-1.5">
      <Poster src={posterUrl} alt={title} className="transition-transform group-hover:-translate-y-0.5" />
      <p className="line-clamp-2 text-sm font-medium leading-tight">{title}</p>
      <p className="text-xs text-muted">{sub}</p>
    </Link>
  );
}

function AllResultsView({ all, q, onType }: { all: AllResults; q: string; onType: (t: MediaType) => void }) {
  const types = MEDIA_TYPES.filter((t) => (all.groups[t]?.length ?? 0) > 0 || all.errors[t]);
  if (all.library.length === 0 && MEDIA_TYPES.every((t) => !all.groups[t]?.length)) {
    return Object.keys(all.errors).length === MEDIA_TYPES.length ? <EmptyState icon={SearchX} title="Search didn't work" description="The search services are unavailable. Try again shortly." /> : <NoResults />;
  }
  return (
    <div className="space-y-8">
      {all.library.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">In your library</h2>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {all.library.map((r) => (
              <li key={r.href}><ResultTile href={r.href} title={r.title} posterUrl={r.posterUrl} sub={`${MEDIA_TYPE_META[r.type].label}${r.year ? ` · ${r.year}` : ""}`} /></li>
            ))}
          </ul>
        </section>
      )}
      {types.map((t) => (
        <section key={t} className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">{MEDIA_TYPE_META[t].plural}</h2>
            {all.groups[t]?.length ? (
              <button type="button" onClick={() => onType(t)} className="text-xs text-accent hover:underline">More {MEDIA_TYPE_META[t].plural.toLowerCase()} for “{q}”</button>
            ) : null}
          </div>
          {all.errors[t] ? (
            <p className="text-sm text-muted">{all.errors[t]}</p>
          ) : (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {all.groups[t]!.map((r) => (
                <li key={`${r.source}:${r.externalId}`}><ResultTile href={`/media/${r.source}/${encodeURIComponent(r.externalId)}`} title={r.title} posterUrl={r.posterUrl} sub={String(r.year ?? "Year unknown")} /></li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export function DiscoverSearch({ browse }: { browse?: ReactNode }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const q = params.get("q") ?? "";
  const typeParam = params.get("type");
  const type: MediaType | "all" = MEDIA_TYPES.includes(typeParam as MediaType) ? (typeParam as MediaType) : "all";

  const [input, setInput] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  // Keep the box in step when the query changes elsewhere (e.g. the header search).
  if (q !== syncedQ) {
    setSyncedQ(q);
    setInput(q);
  }

  const key = `${type}:${q.trim()}`;
  const [result, setResult] = useState<{ key: string; results: MediaSummary[]; all?: AllResults; error?: string } | null>(null);
  const searchable = q.trim().length >= 2;
  const loading = searchable && result?.key !== key;
  const state = { loading, results: result?.key === key ? result.results : [], all: result?.key === key ? result.all : undefined, error: result?.key === key ? result.error : undefined };

  // Debounce typing into the URL so searches are shareable and back-button friendly.
  useEffect(() => {
    if (input === q) return;
    const t = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (input.trim()) next.set("q", input.trim());
      else next.delete("q");
      router.replace(`${pathname}?${next}`, { scroll: false });
    }, 350);
    return () => clearTimeout(t);
  }, [input, q, params, pathname, router]);

  useEffect(() => {
    if (!searchable) return;
    const ctrl = new AbortController();
    fetch(`/api/search?type=${type}&q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Search failed");
        setResult({ key, results: body.results ?? [], all: type === "all" ? body : undefined });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setResult({ key, results: [], error: e.message });
      });
    return () => ctrl.abort();
  }, [key, q, type, searchable]);

  function setType(t: MediaType | "all") {
    const next = new URLSearchParams(params);
    next.set("type", t);
    router.replace(`${pathname}?${next}`, { scroll: false });
  }

  return (
    <div className="space-y-5">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={type === "all" ? "Search everything" : `Search ${MEDIA_TYPE_META[type].plural.toLowerCase()}`}
          aria-label="Search"
          className="h-11 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div role="tablist" aria-label="Media type" className="flex flex-wrap gap-2">
        {(["all", ...MEDIA_TYPES] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={t === type}
            onClick={() => setType(t)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm transition-colors",
              t === type ? "border-accent bg-accent/15 text-foreground" : "border-border text-muted hover:text-foreground",
            )}
          >
            {t === "all" ? "All types" : MEDIA_TYPE_META[t].plural}
          </button>
        ))}
      </div>

      {!searchable ? (
        browse ?? <EmptyState icon={SearchIcon} title="Find something to track" description="Type at least two characters to search." />
      ) : state.loading ? (
        <PosterGridSkeleton />
      ) : state.error ? (
        <EmptyState icon={SearchX} title="Search didn't work" description={state.error} />
      ) : state.all ? (
        <AllResultsView all={state.all} q={q} onType={setType} />
      ) : state.results.length === 0 ? (
        <NoResults />      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {state.results.map((r) => (
            <li key={`${r.source}:${r.externalId}`}>
              <Link href={`/media/${r.source}/${encodeURIComponent(r.externalId)}`} className="group block space-y-1.5">
                <Poster src={r.posterUrl} alt={r.title} className="transition-transform group-hover:-translate-y-0.5" />
                <p className="line-clamp-2 text-sm font-medium leading-tight">{r.title}</p>
                <p className="text-xs text-muted">{r.year ?? "Year unknown"}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
