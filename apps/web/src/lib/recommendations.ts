import "server-only";
import { MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import { getDiscoverSection, getMediaDetails, getTmdbDirectorFilms, type DiscoverSection, type MediaDetails, type MediaSummary } from "@watchd/metadata";
import type { Dashboard } from "./dashboard";
import { metadataConfig } from "./metadata";
import { createClient } from "./supabase/server";

export const summaryHref = (m: { source: string; externalId: string }) => `/media/${m.source}/${encodeURIComponent(m.externalId)}`;

const TYPE_SECTION: Record<MediaType, DiscoverSection> = { movie: "movies", tv: "tv", anime: "anime", manga: "manga", book: "books" };

export interface RecRow {
  key: string;
  title: string;
  reason: string;
  items: MediaSummary[];
  href?: string;
}

const cfg = () => metadataConfig(60 * 60 * 6);

/** Never let one slow source hold up the page. */
export function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

/**
 * Recommendation rows built from the user's own history. Every row says why
 * it is there, and titles already in the library are left out.
 */
export async function loadRecommendations(d: Dashboard): Promise<RecRow[]> {
  const fresh = (items: MediaSummary[], shown: Set<string>) =>
    items.filter((m) => {
      const k = summaryHref(m);
      if (d.inLibrary.has(k) || shown.has(k)) return false;
      if (d.prefs.types.length && !d.prefs.types.includes(m.type)) return false;
      shown.add(k);
      return true;
    });
  const shown = new Set<string>();
  const rows: RecRow[] = [];

  // Because you watched: related titles stored with the media you rated highly or finished recently.
  const db = await createClient();
  const liked = [...d.data.entries]
    .filter((e) => (e.rating ?? 0) >= 8 || (e.status === "completed" && (e.completedOn ?? "") >= d.recentCutoff))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.completedOn ?? "").localeCompare(a.completedOn ?? ""))
    .slice(0, 12);
  if (liked.length) {
    const { data: extras } = await db.from("media_items").select("id, extra").in("id", liked.map((e) => e.mediaId));
    const related = new Map((extras ?? []).map((m: any) => [m.id, (m.extra?.related ?? []) as MediaSummary[]]));
    for (const e of liked) {
      const items = fresh(related.get(e.mediaId) ?? [], shown);
      if (items.length >= 3) rows.push({ key: `because-${e.id}`, title: `Because you ${e.type === "book" || e.type === "manga" ? "read" : "watched"} ${e.title}`, reason: e.rating ? `You rated it ${e.rating}` : "You finished it recently", items });
      if (rows.length === 2) break;
    }
  }

  const external: Promise<RecRow | null>[] = [];
  for (const g of d.favouriteGenres)
    external.push(
      getDiscoverSection(TYPE_SECTION[g.type], cfg(), g.genre).then((items) => ({
        key: `genre-${g.genre}`,
        title: `${g.genre} ${MEDIA_TYPE_META[g.type].plural.toLowerCase()}`,
        reason: "One of your favourite genres",
        items,
        href: `/discover?genre=${encodeURIComponent(g.genre)}&type=${g.type}`,
      })),
    );
  if (d.favouriteDirector && cfg().tmdbToken)
    external.push(
      getTmdbDirectorFilms(d.favouriteDirector.name, cfg().tmdbToken!, cfg()).then((items) => ({
        key: "director",
        title: `More from ${d.favouriteDirector!.name}`,
        reason: `You rated ${d.favouriteDirector!.because} highly`,
        items,
      })),
    );
  external.push(getDiscoverSection("hidden", cfg()).then((items) => ({ key: "hidden", title: "Hidden gems you might enjoy", reason: "Rated highly by the few who have seen them", items })));
  external.push(getDiscoverSection("top", cfg()).then((items) => ({ key: "top", title: "Highly rated titles you haven't seen", reason: "Top rated and not in your library", items })));
  if (d.lightestType)
    external.push(
      getDiscoverSection(TYPE_SECTION[d.lightestType], cfg()).then((items) => ({
        key: "different",
        title: "Discover something different",
        reason: `Popular ${MEDIA_TYPE_META[d.lightestType!].plural.toLowerCase()}, which you track the least`,
        items,
        href: `/discover?type=${d.lightestType}`,
      })),
    );

  const settled = await Promise.all(external.map((p) => within(p, 4000, null)));
  for (const r of settled) if (r) rows.push({ ...r, items: fresh(r.items, shown) });
  return rows.filter((r) => r.items.length >= 3);
}

/** Full details for a few external titles, for hero artwork. Failures are skipped. */
export async function detailsFor(items: MediaSummary[], limit: number): Promise<MediaDetails[]> {
  const out = await Promise.all(items.slice(0, limit).map((m) => within(getMediaDetails(m.source, m.externalId, cfg()), 3000, null)));
  return out.filter((x): x is MediaDetails => x != null);
}
