import { MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import { DISCOVER_SECTIONS, getDiscoverSection, type DiscoverSection, type MediaSummary } from "@watchd/metadata";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { MediaTile } from "@/components/media/media-tile";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { metadataConfig } from "@/lib/metadata";

export const TYPE_SECTION: Record<MediaType, DiscoverSection> = { movie: "movies", tv: "tv", anime: "anime", manga: "manga", book: "books" };

const href = (m: MediaSummary) => `/media/${m.source}/${encodeURIComponent(m.externalId)}`;
const key = (m: { source: string; externalId: string }) => `${m.source}:${m.externalId}`;

export function Row({ items, inLibrary, max = 18 }: { items: MediaSummary[]; inLibrary: Set<string>; max?: number }) {
  return (
    <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
      {items.slice(0, max).map((m) => (
        <li key={key(m)} className="w-28 shrink-0 snap-start sm:w-32">
          <MediaTile
            href={href(m)}
            title={m.title}
            posterUrl={m.posterUrl}
            subtitle={`${MEDIA_TYPE_META[m.type].label}${m.year ? ` · ${m.year}` : ""}`}
            badge={inLibrary.has(key(m)) ? <Badge className="bg-background/80 backdrop-blur">In library</Badge> : undefined}
          />
        </li>
      ))}
    </ul>
  );
}

export function RowSkeleton() {
  return (
    <div className="flex gap-3 overflow-hidden pb-2" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="w-28 shrink-0 space-y-2 sm:w-32">
          <Skeleton className="aspect-[2/3] w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

async function SectionBody({ section, genre, inLibrary, emptyText }: { section: DiscoverSection; genre?: string; inLibrary: Set<string>; emptyText: string }) {
  const items = await getDiscoverSection(section, metadataConfig(60 * 60 * 6), genre).catch(() => []);
  if (items.length === 0) return <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">{emptyText}</p>;
  return <Row items={items} inLibrary={inLibrary} />;
}

export function DiscoverRow({ section, title, genre, inLibrary, action }: { section: DiscoverSection; title?: string; genre?: string; inLibrary: Set<string>; action?: ReactNode }) {
  const needsTmdb = ["movies", "tv"].includes(section);
  const emptyText = needsTmdb && !process.env.TMDB_READ_TOKEN ? "Add a TMDB key to see movies and TV here (README → Setup)." : "Nothing to show right now. The service may be unavailable; try again later.";
  return (
    <section>
      <SectionHeader title={title ?? DISCOVER_SECTIONS[section]} action={action} />
      <Suspense fallback={<RowSkeleton />}>
        <SectionBody section={section} genre={genre} inLibrary={inLibrary} emptyText={emptyText} />
      </Suspense>
    </section>
  );
}

export function GenreLink({ genre, type }: { genre: string; type: MediaType }) {
  return <Link href={`/discover?genre=${encodeURIComponent(genre)}&type=${type}`} className="text-xs text-accent hover:underline">See more</Link>;
}
