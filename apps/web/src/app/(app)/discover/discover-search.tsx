"use client";

import { MEDIA_TYPES, MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import type { MediaSummary } from "@watchd/metadata";
import { SearchX, Search as SearchIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Poster } from "@/components/media/poster";
import { EmptyState } from "@/components/ui/empty-state";
import { PosterGridSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function DiscoverSearch() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const q = params.get("q") ?? "";
  const typeParam = params.get("type");
  const type: MediaType = MEDIA_TYPES.includes(typeParam as MediaType) ? (typeParam as MediaType) : "movie";

  const [input, setInput] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  // Keep the box in step when the query changes elsewhere (e.g. the header search).
  if (q !== syncedQ) {
    setSyncedQ(q);
    setInput(q);
  }

  const key = `${type}:${q.trim()}`;
  const [result, setResult] = useState<{ key: string; results: MediaSummary[]; error?: string } | null>(null);
  const searchable = q.trim().length >= 2;
  const loading = searchable && result?.key !== key;
  const state = { loading, results: result?.key === key ? result.results : [], error: result?.key === key ? result.error : undefined };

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
        setResult({ key, results: body.results });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setResult({ key, results: [], error: e.message });
      });
    return () => ctrl.abort();
  }, [key, q, type, searchable]);

  function setType(t: MediaType) {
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
          placeholder={`Search ${MEDIA_TYPE_META[type].plural.toLowerCase()}`}
          aria-label="Search"
          className="h-11 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div role="tablist" aria-label="Media type" className="flex flex-wrap gap-2">
        {MEDIA_TYPES.map((t) => (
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
            {MEDIA_TYPE_META[t].plural}
          </button>
        ))}
      </div>

      {state.loading ? (
        <PosterGridSkeleton />
      ) : state.error ? (
        <EmptyState icon={SearchX} title="Search didn't work" description={state.error} />
      ) : !searchable ? (
        <EmptyState icon={SearchIcon} title="Find something to track" description="Type at least two characters to search." />
      ) : state.results.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No results"
          description="Try another spelling or media type. Manual entry for missing titles is coming soon."
        />
      ) : (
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
