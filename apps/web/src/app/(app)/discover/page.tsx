import { MEDIA_TYPES, MEDIA_TYPE_META, isMediaType, storedToRating, type MediaType } from "@watchd/core";
import type { MediaSummary } from "@watchd/metadata";
import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeader } from "@/components/ui/page-header";
import { getCurrentUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { DiscoverSearch } from "./discover-search";
import { DiscoverRow, GenreLink, Row, TYPE_SECTION } from "./sections";

export const metadata: Metadata = { title: "Discover" };

type Personal = { inLibrary: Set<string>; becauseYouLiked: { title: string; items: MediaSummary[] }[]; genres: { genre: string; type: MediaType }[] };

/** Recommendations from your own highly rated titles and favourite genres. */
async function loadPersonal(): Promise<Personal> {
  const empty: Personal = { inLibrary: new Set(), becauseYouLiked: [], genres: [] };
  if (!isSupabaseConfigured) return empty;
  const user = await getCurrentUser();
  if (!user) return empty;
  const db = await createClient();
  const [{ data: entries }, profile] = await Promise.all([
    db.from("library_entries").select("rating, media:media_items!inner(type, title, genres, extra, media_external_ids(source, external_id))").eq("user_id", user.id).limit(2000),
    getOwnProfile(user.id),
  ]);
  const rows = (entries ?? []) as any[];
  const inLibrary = new Set<string>(rows.flatMap((r) => (r.media.media_external_ids ?? []).map((x: any) => `${x.source}:${x.external_id}`)));
  const liked = rows.filter((r) => r.rating != null && storedToRating(r.rating) >= 8).sort((a, b) => b.rating - a.rating);

  const becauseYouLiked: Personal["becauseYouLiked"] = [];
  const shown = new Set<string>();
  for (const r of liked) {
    const related = ((r.media.extra?.related ?? []) as (MediaSummary & { relation: string })[]).filter((m) => {
      const k = `${m.source}:${m.externalId}`;
      return !inLibrary.has(k) && !shown.has(k);
    });
    if (related.length < 3) continue;
    related.forEach((m) => shown.add(`${m.source}:${m.externalId}`));
    becauseYouLiked.push({ title: r.media.title, items: related });
    if (becauseYouLiked.length === 3) break;
  }

  // Genres: your stated favourites first, then the genres of what you rate highly.
  const counts = new Map<string, Map<MediaType, number>>();
  for (const r of liked.length ? liked : rows) {
    for (const g of r.media.genres ?? []) {
      const byType = counts.get(g) ?? new Map<MediaType, number>();
      byType.set(r.media.type, (byType.get(r.media.type) ?? 0) + 1);
      counts.set(g, byType);
    }
  }
  const topType = (g: string): MediaType => {
    const byType = counts.get(g);
    if (!byType) return "anime";
    return [...byType.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  };
  const ranked = [...counts.entries()].sort((a, b) => [...b[1].values()].reduce((x, y) => x + y, 0) - [...a[1].values()].reduce((x, y) => x + y, 0)).map(([g]) => g);
  const names = [...new Set([...(profile?.favourite_genres ?? []), ...ranked])].slice(0, 2);
  return { inLibrary, becauseYouLiked, genres: names.map((g) => ({ genre: g, type: topType(g) })) };
}

export default async function DiscoverPage({ searchParams }: PageProps<"/discover">) {
  const { genre, type, q } = await searchParams;
  const personal = await loadPersonal();
  // Searching: skip building the browse sections (they're hidden while results show).
  const genreName = typeof genre === "string" ? genre.slice(0, 60) : null;
  const genreType: MediaType = typeof type === "string" && isMediaType(type) ? type : "movie";

  const browse = genreName ? (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href="/discover" className="text-accent hover:underline">Discover</Link>
        <span className="text-muted">/</span>
        <span>{genreName}</span>
      </div>
      <DiscoverRow section={TYPE_SECTION[genreType]} title={`${genreName} ${MEDIA_TYPE_META[genreType].plural.toLowerCase()}`} genre={genreName} inLibrary={personal.inLibrary} />
      {MEDIA_TYPES.filter((t) => t !== genreType).map((t) => (
        <DiscoverRow key={t} section={TYPE_SECTION[t]} title={`${genreName} ${MEDIA_TYPE_META[t].plural.toLowerCase()}`} genre={genreName} inLibrary={personal.inLibrary} />
      ))}
    </div>
  ) : (
    <div className="space-y-8">
      {personal.becauseYouLiked.map((b) => (
        <section key={b.title}>
          <SectionHeader title={`Because you liked ${b.title}`} />
          <Row items={b.items} inLibrary={personal.inLibrary} />
        </section>
      ))}
      <DiscoverRow section="trending" inLibrary={personal.inLibrary} />
      {personal.genres.map((g) => (
        <DiscoverRow
          key={g.genre}
          section={TYPE_SECTION[g.type]}
          title={`${g.genre} ${MEDIA_TYPE_META[g.type].plural.toLowerCase()} for you`}
          genre={g.genre}
          inLibrary={personal.inLibrary}
          action={<GenreLink genre={g.genre} type={g.type} />}
        />
      ))}
      <DiscoverRow section="movies" inLibrary={personal.inLibrary} />
      <DiscoverRow section="tv" inLibrary={personal.inLibrary} />
      <DiscoverRow section="anime" inLibrary={personal.inLibrary} />
      <DiscoverRow section="books" inLibrary={personal.inLibrary} />
      <DiscoverRow section="manga" inLibrary={personal.inLibrary} />
      <DiscoverRow section="upcoming" inLibrary={personal.inLibrary} />
      <DiscoverRow section="recent" inLibrary={personal.inLibrary} />
      <DiscoverRow section="top" inLibrary={personal.inLibrary} />
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Discover</h1>
      <p className="mb-6 text-sm text-muted">
        Search everything at once or one media type, browse what&apos;s popular, and find more like the titles you rate highly.
      </p>
      <DiscoverSearch browse={typeof q === "string" && q.trim().length >= 2 ? undefined : browse} />
    </div>
  );
}
