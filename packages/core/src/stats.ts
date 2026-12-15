import { addDays, daysBetween, inRange, parseISODate, toISODate, type DateRange, type ISODate } from "./dates";
import { MEDIA_TYPES, MEDIA_TYPE_META, type MediaType } from "./media";
import type { RuntimeSource } from "./runtime";
import type { LibraryStatus } from "./status";

/**
 * Statistics are always computed from stored rows: consumption events,
 * library entries and reviews. Nothing here is hard-coded.
 */
export type EventKind = "movie_watch" | "episode_watch" | "chapter_read" | "pages_read" | "completion" | "manual";

export interface StatEvent {
  id: string;
  entryId: string;
  mediaId: string;
  type: MediaType;
  kind: EventKind;
  date: ISODate;
  quantity: number;
  minutes: number | null;
  runtimeSource: RuntimeSource | null;
  isRepeat: boolean;
}

export interface StatEntry {
  id: string;
  mediaId: string;
  type: MediaType;
  title: string;
  posterUrl: string | null;
  href: string;
  status: LibraryStatus;
  rating: number | null; // 1–10
  genres: string[];
  releaseYear: number | null;
  country: string | null;
  credits: { name: string; role: string }[];
  startedOn: ISODate | null;
  completedOn: ISODate | null;
  createdAt: ISODate;
  repeatCount: number;
  isFavourite: boolean;
}

export interface StatReview {
  id: string;
  mediaId: string;
  rating: number | null;
  date: ISODate;
}

export interface Ranked {
  name: string;
  count: number;
  avgRating?: number | null;
}

/** Events that represent finishing something: a movie viewing or a completed series/book. */
export function isCompletionEvent(e: Pick<StatEvent, "kind">): boolean {
  return e.kind === "movie_watch" || e.kind === "completion";
}

export function isWatchEvent(e: Pick<StatEvent, "kind">): boolean {
  return e.kind === "movie_watch" || e.kind === "episode_watch";
}

export function isReadEvent(e: Pick<StatEvent, "kind">): boolean {
  return e.kind === "chapter_read" || e.kind === "pages_read";
}

/** Current and longest runs of consecutive days with at least one event. */
export function streaks(dates: Iterable<ISODate>, today: ISODate): { current: number; longest: number; longestEnd: ISODate | null } {
  const days = [...new Set([...dates].map((d) => d.slice(0, 10)))].sort();
  let longest = 0;
  let longestEnd: ISODate | null = null;
  let run = 0;
  let prev: ISODate | null = null;
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    if (run > longest) {
      longest = run;
      longestEnd = d;
    }
    prev = d;
  }
  // The current streak may end today or yesterday (today not logged yet).
  const set = new Set(days);
  let current = 0;
  let cursor = set.has(today) ? today : addDays(today, -1);
  while (set.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest, longestEnd };
}

/** Count of events per day, for heatmaps and calendars. */
export function activityByDay(events: ReadonlyArray<Pick<StatEvent, "date" | "quantity" | "kind">>): Map<ISODate, number> {
  const map = new Map<ISODate, number>();
  for (const e of events) map.set(e.date, (map.get(e.date) ?? 0) + 1);
  return map;
}

function rank(map: Map<string, { count: number; ratings: number[] }>, limit = 10): Ranked[] {
  return [...map.entries()]
    .map(([name, v]) => ({
      name,
      count: v.count,
      avgRating: v.ratings.length ? round1(v.ratings.reduce((a, b) => a + b, 0) / v.ratings.length) : null,
    }))
    .sort((a, b) => b.count - a.count || (b.avgRating ?? 0) - (a.avgRating ?? 0) || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function bump(map: Map<string, { count: number; ratings: number[] }>, key: string, rating: number | null) {
  const v = map.get(key) ?? { count: 0, ratings: [] };
  v.count++;
  if (rating != null) v.ratings.push(rating);
  map.set(key, v);
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export interface Stats {
  range: DateRange;
  consumption: {
    uniqueCompleted: number;
    totalCompletions: number; // includes rewatches and rereads
    rewatches: number;
    byType: Record<MediaType, number>;
    episodes: number;
    chapters: number;
    pages: number;
    watchMinutes: number;
    estimatedWatchMinutes: number;
    unknownRuntimeEvents: number;
    watchMinutesByType: Record<MediaType, number>;
    readingMinutes: number;
    averageDailyWatchMinutes: number;
    monthly: { month: string; completions: number; watchMinutes: number; episodes: number; chapters: number; pages: number }[];
    yearly: { year: string; completions: number; watchMinutes: number }[];
    weekly: { week: ISODate; watchMinutes: number }[];
    completionRate: number | null;
    dropRate: number | null;
    backlog: number;
  };
  ratings: {
    average: number | null;
    count: number;
    distribution: { rating: number; count: number }[];
    averageByType: { type: MediaType; average: number | null; count: number }[];
    highest: StatEntry[];
    lowest: StatEntry[];
    trend: { month: string; average: number }[];
  };
  preferences: {
    genres: Ranked[];
    topRatedGenres: Ranked[];
    directors: Ranked[];
    actors: Ranked[];
    authors: Ranked[];
    studios: Ranked[];
    decades: Ranked[];
    countries: Ranked[];
  };
  habits: {
    currentStreak: number;
    longestStreak: number;
    longestStreakEnd: ISODate | null;
    mostActiveMonth: { month: string; events: number } | null;
    weekdays: { day: number; events: number }[];
    mostActiveWeekday: number | null;
    averageDaysToCompleteSeries: number | null;
    averageDaysToFinishBook: number | null;
    mostRewatched: (StatEntry & { times: number })[];
  };
  completedMedia: StatEntry[]; // poster wall for the period, newest first
  reviewsWritten: number;
}

const zeroByType = () => Object.fromEntries(MEDIA_TYPES.map((t) => [t, 0])) as Record<MediaType, number>;

export function computeStats(input: {
  entries: ReadonlyArray<StatEntry>;
  events: ReadonlyArray<StatEvent>;
  reviews: ReadonlyArray<StatReview>;
  range: DateRange;
  today: ISODate;
}): Stats {
  const { entries, range, today } = input;
  const events = input.events.filter((e) => inRange(e.date, range));
  const reviews = input.reviews.filter((r) => inRange(r.date, range));
  const byEntry = new Map(entries.map((e) => [e.id, e]));
  const byMedia = new Map(entries.map((e) => [e.mediaId, e]));

  // Consumption ----------------------------------------------------------
  const completions = events.filter(isCompletionEvent);
  const byType = zeroByType();
  const watchMinutesByType = zeroByType();
  const completedMediaIds = new Set<string>();
  let rewatches = 0;
  for (const e of completions) {
    byType[e.type]++;
    completedMediaIds.add(e.mediaId);
    if (e.isRepeat) rewatches++;
  }
  let episodes = 0, chapters = 0, pages = 0, watchMinutes = 0, estimatedWatchMinutes = 0, unknown = 0, readingMinutes = 0;
  const monthly = new Map<string, Stats["consumption"]["monthly"][number]>();
  const yearly = new Map<string, Stats["consumption"]["yearly"][number]>();
  const weekly = new Map<ISODate, number>();
  for (const e of events) {
    const m = e.date.slice(0, 7);
    const mo = monthly.get(m) ?? { month: m, completions: 0, watchMinutes: 0, episodes: 0, chapters: 0, pages: 0 };
    const y = e.date.slice(0, 4);
    const yr = yearly.get(y) ?? { year: y, completions: 0, watchMinutes: 0 };
    if (isCompletionEvent(e)) {
      mo.completions++;
      yr.completions++;
    }
    if (e.kind === "episode_watch") {
      episodes += e.quantity;
      mo.episodes += e.quantity;
    }
    if (e.kind === "chapter_read") {
      chapters += e.quantity;
      mo.chapters += e.quantity;
    }
    if (e.kind === "pages_read") {
      pages += e.quantity;
      mo.pages += e.quantity;
    }
    if (isWatchEvent(e)) {
      if (e.minutes == null) unknown++;
      else {
        watchMinutes += e.minutes;
        watchMinutesByType[e.type] += e.minutes;
        if (e.runtimeSource === "estimated") estimatedWatchMinutes += e.minutes;
        mo.watchMinutes += e.minutes;
        yr.watchMinutes += e.minutes;
        const d = parseISODate(e.date);
        const wk = toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
        weekly.set(wk, (weekly.get(wk) ?? 0) + e.minutes);
      }
    }
    if (isReadEvent(e) && e.minutes != null) readingMinutes += e.minutes;
    monthly.set(m, mo);
    yearly.set(y, yr);
  }
  const firstDate = range.from ?? (input.events.length ? input.events.reduce((a, e) => (e.date < a ? e.date : a), today) : today);
  const lastDate = range.to && range.to < today ? range.to : today;
  const spanDays = Math.max(1, daysBetween(firstDate, lastDate) + 1);

  const started = entries.filter((e) => e.status !== "planned");
  const completedCount = entries.filter((e) => e.status === "completed" || e.status === "repeating").length;
  const droppedCount = entries.filter((e) => e.status === "dropped").length;

  // Ratings --------------------------------------------------------------
  // Personal ratings live on library entries; when a period is chosen only
  // titles completed (or reviewed) in that period count.
  const periodBound = range.from != null || range.to != null;
  const reviewedIds = new Set(reviews.map((r) => r.mediaId));
  const rated = entries.filter(
    (e) => e.rating != null && (!periodBound || completedMediaIds.has(e.mediaId) || reviewedIds.has(e.mediaId)),
  );
  const ratingSum = rated.reduce((a, e) => a + e.rating!, 0);
  const distribution = Array.from({ length: 19 }, (_, i) => ({ rating: 1 + i / 2, count: 0 }));
  for (const e of rated) distribution[Math.round((e.rating! - 1) * 2)]!.count++;
  const sortedRated = [...rated].sort((a, b) => b.rating! - a.rating! || a.title.localeCompare(b.title));
  const trendMap = new Map<string, number[]>();
  for (const e of rated) {
    const when = e.completedOn ?? e.createdAt;
    const k = when.slice(0, 7);
    trendMap.set(k, [...(trendMap.get(k) ?? []), e.rating!]);
  }

  // Preferences ----------------------------------------------------------
  const genres = new Map<string, { count: number; ratings: number[] }>();
  const directors = new Map<string, { count: number; ratings: number[] }>();
  const actors = new Map<string, { count: number; ratings: number[] }>();
  const authors = new Map<string, { count: number; ratings: number[] }>();
  const studios = new Map<string, { count: number; ratings: number[] }>();
  const decades = new Map<string, { count: number; ratings: number[] }>();
  const countries = new Map<string, { count: number; ratings: number[] }>();
  for (const id of completedMediaIds) {
    const e = byMedia.get(id);
    if (!e) continue;
    for (const g of e.genres) bump(genres, g, e.rating);
    for (const c of e.credits) {
      if (c.role === "Director") bump(directors, c.name, e.rating);
      else if (c.role === "Author") bump(authors, c.name, e.rating);
      else if (c.role === "Studio" && e.type === "anime") bump(studios, c.name, e.rating);
      else if (c.role === "Cast" || c.role.startsWith("as ")) bump(actors, c.name, e.rating);
    }
    if (e.releaseYear) bump(decades, `${Math.floor(e.releaseYear / 10) * 10}s`, e.rating);
    if (e.country) bump(countries, e.country, e.rating);
  }
  const topRatedGenres = [...genres.entries()]
    .map(([name, v]) => ({ name, count: v.count, avgRating: v.ratings.length ? round1(v.ratings.reduce((a, b) => a + b, 0) / v.ratings.length) : null }))
    .filter((g) => g.avgRating != null)
    .sort((a, b) => b.avgRating! - a.avgRating! || b.count - a.count)
    .slice(0, 10);

  // Habits ---------------------------------------------------------------
  const s = streaks(input.events.map((e) => e.date), today);
  const weekdays = Array.from({ length: 7 }, (_, day) => ({ day, events: 0 }));
  for (const e of events) weekdays[parseISODate(e.date).getDay()]!.events++;
  const monthCounts = new Map<string, number>();
  for (const e of events) monthCounts.set(e.date.slice(0, 7), (monthCounts.get(e.date.slice(0, 7)) ?? 0) + 1);
  const topMonth = [...monthCounts.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
  const durations = (types: MediaType[]) => {
    const ds = entries
      .filter((e) => types.includes(e.type) && e.startedOn && e.completedOn && inRange(e.completedOn, range))
      .map((e) => daysBetween(e.startedOn!, e.completedOn!) + 1)
      .filter((d) => d > 0);
    return ds.length ? round1(ds.reduce((a, b) => a + b, 0) / ds.length) : null;
  };
  const busiestDay = weekdays.reduce((a, b) => (b.events > a.events ? b : a), weekdays[0]!);

  // Rewatches by entry, from events (each viewing is an event).
  const repeatCounts = new Map<string, number>();
  for (const e of completions) repeatCounts.set(e.entryId, (repeatCounts.get(e.entryId) ?? 0) + 1);
  const mostRewatched = [...repeatCounts.entries()]
    .filter(([, n]) => n > 1)
    .map(([id, times]) => ({ ...byEntry.get(id)!, times }))
    .filter((e) => e.id)
    .sort((a, b) => b.times - a.times)
    .slice(0, 5);

  const completedMedia = [...completedMediaIds]
    .map((id) => byMedia.get(id))
    .filter((e): e is StatEntry => Boolean(e))
    .sort((a, b) => (b.completedOn ?? "").localeCompare(a.completedOn ?? ""));

  return {
    range,
    consumption: {
      uniqueCompleted: completedMediaIds.size,
      totalCompletions: completions.length,
      rewatches,
      byType,
      episodes,
      chapters,
      pages,
      watchMinutes,
      estimatedWatchMinutes,
      unknownRuntimeEvents: unknown,
      watchMinutesByType,
      readingMinutes,
      averageDailyWatchMinutes: Math.round(watchMinutes / spanDays),
      monthly: [...monthly.values()].sort((a, b) => a.month.localeCompare(b.month)),
      yearly: [...yearly.values()].sort((a, b) => a.year.localeCompare(b.year)),
      weekly: [...weekly.entries()].map(([week, watchMinutes]) => ({ week, watchMinutes })).sort((a, b) => a.week.localeCompare(b.week)),
      completionRate: started.length ? round1((completedCount / started.length) * 100) : null,
      dropRate: started.length ? round1((droppedCount / started.length) * 100) : null,
      backlog: entries.filter((e) => e.status === "planned").length,
    },
    ratings: {
      average: rated.length ? round1(ratingSum / rated.length) : null,
      count: rated.length,
      distribution,
      averageByType: MEDIA_TYPES.map((type) => {
        const r = rated.filter((e) => e.type === type);
        return { type, count: r.length, average: r.length ? round1(r.reduce((a, e) => a + e.rating!, 0) / r.length) : null };
      }),
      highest: sortedRated.slice(0, 5),
      lowest: [...sortedRated].reverse().slice(0, 5),
      trend: [...trendMap.entries()]
        .map(([month, rs]) => ({ month, average: round1(rs.reduce((a, b) => a + b, 0) / rs.length) }))
        .sort((a, b) => a.month.localeCompare(b.month)),
    },
    preferences: {
      genres: rank(genres),
      topRatedGenres,
      directors: rank(directors),
      actors: rank(actors),
      authors: rank(authors),
      studios: rank(studios),
      decades: rank(decades).sort((a, b) => a.name.localeCompare(b.name)),
      countries: rank(countries),
    },
    habits: {
      currentStreak: s.current,
      longestStreak: s.longest,
      longestStreakEnd: s.longestEnd,
      mostActiveMonth: topMonth ? { month: topMonth[0], events: topMonth[1] } : null,
      weekdays,
      mostActiveWeekday: busiestDay.events > 0 ? busiestDay.day : null,
      averageDaysToCompleteSeries: durations(["tv", "anime"]),
      averageDaysToFinishBook: durations(["book"]),
      mostRewatched,
    },
    completedMedia,
    reviewsWritten: reviews.length,
  };
}

/** Human label for a total, e.g. "3 movies", using the type's plural. */
export function countLabel(n: number, type: MediaType): string {
  const meta = MEDIA_TYPE_META[type];
  return `${n.toLocaleString("en-AU")} ${n === 1 ? meta.label.toLowerCase() : meta.plural.toLowerCase()}`;
}
