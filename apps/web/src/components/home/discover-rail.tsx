"use client";

import { MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import type { MediaSummary } from "@watchd/metadata";
import { Check } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AddAction } from "./card-actions";
import { FilterTabs } from "./filter-tabs";
import { MediaCard, TypeLabel } from "./media-card";
import { Rail, RailItem } from "./rail";

const hrefOf = (m: MediaSummary) => `/media/${m.source}/${encodeURIComponent(m.externalId)}`;

/** Rail of external titles with a one-tap add. Titles already in the library show a tick instead. */
export function SummaryRail({ items, inLibrary, label, note }: { items: MediaSummary[]; inLibrary: string[]; label: string; note?: (m: MediaSummary) => string | null }) {
  const have = new Set(inLibrary);
  return (
    <Rail label={label}>
      {items.map((m) => {
        const href = hrefOf(m);
        const owned = have.has(href);
        const extra = note?.(m);
        return (
          <RailItem key={href}>
            <MediaCard
              href={href}
              title={m.title}
              posterUrl={m.posterUrl}
              badge={owned ? <span className="inline-flex size-6 items-center justify-center rounded-full bg-black/70 text-white" title="In your library"><Check className="size-3.5" aria-hidden /><span className="sr-only">In your library</span></span> : undefined}
              actions={owned ? undefined : <AddAction source={m.source} externalId={m.externalId} title={m.title} />}
              meta={
                <>
                  <p className="flex items-center gap-2"><TypeLabel type={m.type} />{m.year && <span className="tabular-nums">{m.year}</span>}</p>
                  {extra && <p className="tabular-nums">{extra}</p>}
                </>
              }
            />
          </RailItem>
        );
      })}
    </Rail>
  );
}

const TABS = [
  { key: "trending", label: "Trending" },
  { key: "movies", label: "Movies" },
  { key: "tv", label: "TV" },
  { key: "anime", label: "Anime" },
  { key: "books", label: "Books" },
  { key: "manga", label: "Manga" },
  { key: "recent", label: "New releases" },
] as const;
type Tab = (typeof TABS)[number]["key"];
const TAB_TYPE: Partial<Record<Tab, MediaType>> = { movies: "movie", tv: "tv", anime: "anime", books: "book", manga: "manga" };

/** Trending and popular titles, switchable by category without leaving the page. */
export function TrendingRail({ initial, inLibrary, types }: { initial: MediaSummary[]; inLibrary: string[]; types: MediaType[] }) {
  const [tab, setTab] = useState<Tab>("trending");
  const [cache, setCache] = useState<Partial<Record<Tab, MediaSummary[] | "error">>>({ trending: initial.length ? initial : "error" });
  const tabs = TABS.filter((t) => !TAB_TYPE[t.key] || !types.length || types.includes(TAB_TYPE[t.key]!));

  const select = (t: Tab) => {
    setTab(t);
    if (cache[t]) return;
    fetch(`/api/discover?section=${t}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { results: MediaSummary[] }) => setCache((c) => ({ ...c, [t]: j.results })))
      .catch(() => setCache((c) => ({ ...c, [t]: "error" })));
  };

  const items = cache[tab];
  return (
    <div className="space-y-3">
      <FilterTabs label="Trending category" value={tab} onChange={select} options={[...tabs]} />
      {items === undefined ? (
        <RailSkeleton />
      ) : items === "error" ? (
        <p className="text-sm text-muted">
          Couldn&apos;t load {tab === "trending" ? "trending titles" : TABS.find((t) => t.key === tab)!.label.toLowerCase()}.{" "}
          <button type="button" className="text-accent hover:underline" onClick={() => { setCache((c) => ({ ...c, [tab]: undefined })); select(tab); }}>Try again</button>
        </p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">Nothing to show for {TAB_TYPE[tab] ? MEDIA_TYPE_META[TAB_TYPE[tab]!].plural.toLowerCase() : "this list"} right now.</p>
      ) : (
        <SummaryRail items={items} inLibrary={inLibrary} label={TABS.find((t) => t.key === tab)!.label} />
      )}
    </div>
  );
}

export function RailSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="flex gap-3 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="w-[var(--card-w)] shrink-0 space-y-2">
          <Skeleton className="aspect-[2/3] w-full rounded-xl" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}
