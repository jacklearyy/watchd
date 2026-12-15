import "server-only";
import {
  MEDIA_TYPE_META,
  addDays,
  computeStats,
  normaliseDashboardPrefs,
  periodRange,
  progressPercent,
  progressTotal,
  remainingMinutes,
  startOfMonth,
  startOfWeek,
  type DashboardPrefs,
  type MediaType,
  type Priority,
} from "@watchd/core";
import { mediaHref } from "./media-key";
import { getOwnProfile, publicImageUrl } from "./profile";
import { createClient } from "./supabase/server";
import { fetchAll, formatMinutes, loadUserData, type UserData } from "./user-data";

const MEDIA = "id, type, title, synopsis, poster_url, backdrop_url, release_year, genres, runtime_minutes, runtime_source, episode_count, chapter_count, page_count, next_release_on, next_release_label, media_external_ids(source, external_id)";
const PRIORITY_RANK: Record<string, number> = { very_high: 0, high: 1, medium: 2, low: 3, very_low: 4 };

export interface ProgressItem {
  entryId: string;
  type: MediaType;
  title: string;
  href: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  synopsis: string | null;
  year: number | null;
  genres: string[];
  status: string;
  progress: number;
  total: number | null;
  percent: number | null;
  lastActivity: string | null;
  rating: number | null;
}

export interface WatchlistItem {
  entryId: string;
  type: MediaType;
  title: string;
  href: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  synopsis: string | null;
  year: number | null;
  genres: string[];
  priority: Priority | null;
  queuePosition: number | null;
  added: string;
  minutes: number | null;
  runtimeLabel: string | null;
}

export interface RecentItem {
  key: string;
  mediaId: string;
  type: MediaType;
  title: string;
  href: string;
  posterUrl: string | null;
  date: string;
  rating: number | null;
  reviewed: boolean;
  rewatch: boolean;
}

export interface UpcomingItem {
  key: string;
  mediaId: string;
  type: MediaType;
  title: string;
  href: string;
  posterUrl: string | null;
  date: string;
  label: string;
}

export interface FeedItem {
  key: string;
  date: string;
  verb: string;
  title: string;
  href: string;
}

export interface Insight {
  text: string;
  href: string;
}

export interface Dashboard {
  name: string;
  avatarUrl: string | null;
  dateFormat: string;
  prefs: DashboardPrefs;
  data: UserData;
  /** Library hrefs, used to keep recommendations to titles you haven't added. */
  inLibrary: Set<string>;
  continueItems: ProgressItem[];
  watchlist: WatchlistItem[];
  recent: RecentItem[];
  upcoming: UpcomingItem[];
  feed: FeedItem[];
  insights: Insight[];
  weekly: { week: string; minutes: number }[];
  streak: number;
  stats: { label: string; value: string; href: string }[];
  summary: string;
  favouriteGenres: { genre: string; type: MediaType }[];
  favouriteDirector: { name: string; because: string } | null;
  lightestType: MediaType | null;
  /** Completions on or after this date count as "recent" for recommendations. */
  recentCutoff: string;
}

const lengthLabel = (type: MediaType, m: any): string | null => {
  if (type === "movie") return m.runtime_minutes ? formatMinutes(m.runtime_minutes) : null;
  if (type === "tv" || type === "anime") return m.episode_count ? `${m.episode_count} episodes` : null;
  if (type === "book") return m.page_count ? `${m.page_count} pages` : null;
  return m.chapter_count ? `${m.chapter_count} chapters` : null;
};

export async function loadDashboard(userId: string, today: string): Promise<Dashboard> {
  const db = await createClient();
  const [profile, data] = await Promise.all([getOwnProfile(userId), loadUserData(userId)]);
  const prefs = normaliseDashboardPrefs(profile?.dashboard_prefs);

  const [current, planned, { data: releases }, { data: airing }, hrefRows] = await Promise.all([
    db.from("library_entries").select(`id, status, progress, rating, media:media_items!inner(${MEDIA})`).eq("user_id", userId).in("status", ["in_progress", "repeating"]).limit(60).then((r) => (r.data ?? []) as any[]),
    fetchAll<any>((a, b) =>
      db.from("library_entries").select(`id, priority, queue_position, created_at, progress, runtime_override_minutes, media:media_items!inner(${MEDIA})`).eq("user_id", userId).eq("status", "planned").order("id").range(a, b),
    ),
    db.from("library_entries").select(`id, media:media_items!inner(${MEDIA})`).eq("user_id", userId).neq("status", "dropped").gte("media.next_release_on", today).lte("media.next_release_on", addDays(today, 180)).limit(30),
    db
      .from("library_entries")
      .select("id, media:media_items!inner(id, type, title, poster_url, media_external_ids(source, external_id), media_episodes!inner(season_number, episode_number, air_date))")
      .eq("user_id", userId)
      .in("status", ["in_progress", "planned", "on_hold", "repeating"])
      .gte("media.media_episodes.air_date", today)
      .lte("media.media_episodes.air_date", addDays(today, 90))
      .limit(30),
    fetchAll<any>((a, b) => db.from("library_entries").select("media:media_items!inner(id, media_external_ids(source, external_id))").eq("user_id", userId).order("id").range(a, b)),
  ]);

  const inLibrary = new Set<string>(hrefRows.map((r) => mediaHref(r.media.media_external_ids, r.media.id)));
  const entryById = new Map(data.entries.map((e) => [e.id, e]));
  const lastByEntry = new Map<string, string>();
  for (const e of data.events) if (!lastByEntry.has(e.entryId) || lastByEntry.get(e.entryId)! < e.date) lastByEntry.set(e.entryId, e.date);

  const continueItems: ProgressItem[] = current
    .map((r) => {
      const type = r.media.type as MediaType;
      const total = progressTotal(type, r.media);
      return {
        entryId: r.id,
        type,
        title: r.media.title,
        href: mediaHref(r.media.media_external_ids, r.media.id),
        posterUrl: r.media.poster_url,
        backdropUrl: r.media.backdrop_url,
        synopsis: r.media.synopsis,
        year: r.media.release_year,
        genres: r.media.genres ?? [],
        status: r.status,
        progress: r.progress,
        total,
        percent: progressPercent(r.progress, total),
        lastActivity: lastByEntry.get(r.id) ?? null,
        rating: entryById.get(r.id)?.rating ?? null,
      };
    })
    .sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));

  const watchlist: WatchlistItem[] = planned.map((r) => {
    const type = r.media.type as MediaType;
    return {
      entryId: r.id,
      type,
      title: r.media.title,
      href: mediaHref(r.media.media_external_ids, r.media.id),
      posterUrl: r.media.poster_url,
      backdropUrl: r.media.backdrop_url,
      synopsis: r.media.synopsis,
      year: r.media.release_year,
      genres: r.media.genres ?? [],
      priority: r.priority,
      queuePosition: r.queue_position,
      added: r.created_at.slice(0, 10),
      minutes: remainingMinutes(type, r.media, r.progress, r.runtime_override_minutes),
      runtimeLabel: lengthLabel(type, r.media),
    };
  });
  watchlist.sort((a, b) => (PRIORITY_RANK[a.priority ?? ""] ?? 9) - (PRIORITY_RANK[b.priority ?? ""] ?? 9) || (a.queuePosition ?? 1e9) - (b.queuePosition ?? 1e9) || b.added.localeCompare(a.added));

  const reviewed = new Set(data.reviews.map((r) => r.mediaId));
  const recent: RecentItem[] = data.events
    .filter((e) => e.kind === "movie_watch" || e.kind === "completion")
    .slice(0, 30)
    .map((e) => ({
      key: e.id,
      mediaId: e.mediaId,
      type: e.type,
      title: e.title,
      href: e.href,
      posterUrl: e.posterUrl,
      date: e.date,
      rating: entryById.get(e.entryId)?.rating ?? null,
      reviewed: reviewed.has(e.mediaId),
      rewatch: e.isRepeat,
    }));

  const upcoming: UpcomingItem[] = [];
  for (const r of (releases ?? []) as any[])
    upcoming.push({ key: `r${r.id}`, mediaId: r.media.id, type: r.media.type, date: r.media.next_release_on, title: r.media.title, label: r.media.next_release_label ?? "Release", href: mediaHref(r.media.media_external_ids, r.media.id), posterUrl: r.media.poster_url });
  for (const r of (airing ?? []) as any[]) {
    const next = [...r.media.media_episodes].sort((a: any, b: any) => a.air_date.localeCompare(b.air_date))[0];
    if (next && !upcoming.some((u) => u.title === r.media.title))
      upcoming.push({ key: `a${r.id}`, mediaId: r.media.id, type: r.media.type, date: next.air_date, title: r.media.title, label: `Season ${next.season_number}, episode ${next.episode_number}`, href: mediaHref(r.media.media_external_ids, r.media.id), posterUrl: r.media.poster_url });
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));

  // Activity feed: viewing and reading events, reviews and watchlist additions, newest first.
  const feed: FeedItem[] = [];
  const verbFor = (kind: string, type: MediaType, q: number) =>
    kind === "movie_watch" ? "Watched" : kind === "completion" ? (type === "book" || type === "manga" ? "Finished" : "Completed") : kind === "episode_watch" ? (q > 1 ? `Watched ${q} episodes of` : "Watched an episode of") : kind === "chapter_read" ? `Read ${q} ${q === 1 ? "chapter" : "chapters"} of` : kind === "pages_read" ? `Read ${q} pages of` : "Logged";
  for (const e of data.events.slice(0, 12)) feed.push({ key: `e${e.id}`, date: e.date, verb: verbFor(e.kind, e.type, e.quantity), title: e.title, href: e.href });
  const titleByMedia = new Map(data.entries.map((e) => [e.mediaId, e]));
  for (const r of [...data.reviews].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)) {
    const m = titleByMedia.get(r.mediaId);
    if (m) feed.push({ key: `r${r.id}`, date: r.date, verb: r.rating != null ? `Reviewed and rated ${r.rating}` : "Reviewed", title: m.title, href: m.href });
  }
  for (const w of [...watchlist].sort((a, b) => b.added.localeCompare(a.added)).slice(0, 6)) feed.push({ key: `w${w.entryId}`, date: w.added, verb: "Added to watchlist", title: w.title, href: w.href });
  feed.sort((a, b) => b.date.localeCompare(a.date));

  // Insights, all calculated from stored events.
  const monthStart = startOfMonth(today);
  const lastMonthStart = startOfMonth(addDays(monthStart, -1));
  const range = (from: string, to: string) => computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range: { from, to }, today });
  const thisMonth = range(monthStart, today);
  const lastMonth = range(lastMonthStart, addDays(monthStart, -1));
  const year = computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range: periodRange("year", today), today });
  const allTime = computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range: { from: null, to: null }, today });

  const insights: Insight[] = [];
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const movies = thisMonth.consumption.byType.movie;
  if (movies) insights.push({ text: `You watched ${plural(movies, "movie", "movies")} this month`, href: "/stats?period=month" });
  const books = thisMonth.consumption.byType.book - lastMonth.consumption.byType.book;
  if (thisMonth.consumption.byType.book || lastMonth.consumption.byType.book)
    insights.push({ text: books === 0 ? `Same number of books as last month (${thisMonth.consumption.byType.book})` : `${plural(Math.abs(books), "book", "books")} ${books > 0 ? "more" : "fewer"} than last month`, href: "/stats?period=month" });
  const animeMinutes = thisMonth.consumption.watchMinutesByType.anime;
  if (animeMinutes >= 60) insights.push({ text: `${formatMinutes(animeMinutes)} of anime this month`, href: "/stats?period=month" });
  const topGenre = year.preferences.genres[0];
  if (topGenre) insights.push({ text: `Your most-watched genre this year is ${topGenre.name.toLowerCase()}`, href: "/stats?period=year" });
  const movieAvg = allTime.ratings.averageByType.find((t) => t.type === "movie");
  if (movieAvg?.average != null && movieAvg.count >= 3) insights.push({ text: `Your average movie rating is ${movieAvg.average.toFixed(1)}/10`, href: "/stats" });

  const byWeek = new Map(allTime.consumption.weekly.map((w) => [w.week, w.watchMinutes]));
  const thisWeek = startOfWeek(today);
  const weekly = Array.from({ length: 12 }, (_, i) => addDays(thisWeek, (i - 11) * 7)).map((week) => ({ week, minutes: byWeek.get(week) ?? 0 }));

  const c = allTime.consumption;
  const lib = (q: string) => `/library?${q}`;
  const stats = [
    { label: "Movies watched", value: c.byType.movie.toLocaleString("en-AU"), href: lib("type=movie&status=completed") },
    { label: "TV shows", value: c.byType.tv.toLocaleString("en-AU"), href: lib("type=tv&status=completed") },
    { label: "Anime", value: c.byType.anime.toLocaleString("en-AU"), href: lib("type=anime&status=completed") },
    { label: "Books", value: c.byType.book.toLocaleString("en-AU"), href: lib("type=book&status=completed") },
    { label: "Manga", value: c.byType.manga.toLocaleString("en-AU"), href: lib("type=manga&status=completed") },
    { label: "Watch time", value: formatMinutes(c.watchMinutes), href: "/stats" },
    { label: "Average rating", value: allTime.ratings.average != null ? allTime.ratings.average.toFixed(1) : "None yet", href: "/stats#ratings" },
  ];

  const weekAgo = addDays(today, -6);
  const lastWeek = data.events.filter((e) => e.date >= weekAgo);
  const finished = lastWeek.filter((e) => e.kind === "movie_watch" || e.kind === "completion").length;
  const episodes = lastWeek.filter((e) => e.kind === "episode_watch").reduce((s, e) => s + e.quantity, 0);
  const parts = [finished && plural(finished, "title finished", "titles finished"), episodes && plural(episodes, "episode", "episodes")].filter(Boolean);
  const summary = parts.length ? `This week: ${parts.join(" and ")}.` : continueItems[0] ? `You're partway through ${continueItems[0].title}.` : "";

  // Favourite genres: your own picks first, then what you rate highly.
  const genreType = (g: string): MediaType => {
    const counts = new Map<MediaType, number>();
    for (const e of data.entries) if (e.genres.includes(g)) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "movie";
  };
  const genreNames = [...new Set([...(profile?.favourite_genres ?? []), ...allTime.preferences.topRatedGenres.map((g) => g.name), ...allTime.preferences.genres.map((g) => g.name)])].slice(0, 2);
  const topDirector = allTime.preferences.directors.find((d) => d.count >= 2 && (d.avgRating ?? 0) >= 7) ?? null;
  const directorFilm = topDirector ? data.entries.filter((e) => e.credits.some((c: any) => c.role === "Director" && c.name === topDirector.name)).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0] : null;
  const typeCounts = new Map<MediaType, number>();
  for (const e of data.entries) typeCounts.set(e.type, (typeCounts.get(e.type) ?? 0) + 1);
  const lightestType = data.entries.length >= 5 ? (Object.keys(MEDIA_TYPE_META) as MediaType[]).sort((a, b) => (typeCounts.get(a) ?? 0) - (typeCounts.get(b) ?? 0))[0]! : null;

  return {
    name: profile?.display_name || profile?.username || "there",
    avatarUrl: publicImageUrl("avatars", profile?.avatar_path ?? null),
    dateFormat: profile?.date_format ?? "d MMM yyyy",
    prefs,
    data,
    inLibrary,
    continueItems,
    watchlist,
    recent,
    upcoming,
    feed: feed.slice(0, 8),
    insights: insights.slice(0, 4),
    weekly,
    streak: allTime.habits.currentStreak,
    stats,
    summary,
    favouriteGenres: genreNames.map((g) => ({ genre: g, type: genreType(g) })),
    favouriteDirector: topDirector && directorFilm ? { name: topDirector.name, because: directorFilm.title } : null,
    lightestType,
    recentCutoff: addDays(today, -60),
  };
}
