import { describe, expect, it } from "vitest";
import { computeStats, streaks, type StatEntry, type StatEvent } from "./stats";
import { goalProgress, goalTitle } from "./goals";
import { periodRange, formatDate, startOfWeek } from "./dates";
import { remainingMinutes, statusAfterProgress, progressText } from "./tracking";

const entry = (p: Partial<StatEntry> & { id: string; mediaId: string; type: StatEntry["type"] }): StatEntry => ({
  title: p.id, posterUrl: null, href: "#", status: "completed", rating: null, genres: [], releaseYear: null, country: null,
  credits: [], startedOn: null, completedOn: null, createdAt: "2026-01-01", repeatCount: 0, isFavourite: false, ...p,
});
let n = 0;
const ev = (p: Partial<StatEvent> & { entryId: string; mediaId: string; type: StatEvent["type"]; kind: StatEvent["kind"]; date: string }): StatEvent => ({
  id: String(++n), quantity: 1, minutes: null, runtimeSource: null, isRepeat: false, ...p,
});

const entries = [
  entry({ id: "e1", mediaId: "m1", type: "movie", rating: 8, genres: ["Drama"], releaseYear: 1994, credits: [{ name: "Ava D", role: "Director" }, { name: "Sam", role: "as Hero" }], completedOn: "2026-03-02" }),
  entry({ id: "e2", mediaId: "m2", type: "anime", rating: 9.5, genres: ["Drama", "Action"], releaseYear: 2019, credits: [{ name: "Studio X", role: "Studio" }], startedOn: "2026-03-01", completedOn: "2026-03-03" }),
  entry({ id: "e3", mediaId: "m3", type: "book", status: "planned" }),
  entry({ id: "e4", mediaId: "m4", type: "manga", status: "dropped", rating: 3 }),
];
const events = [
  ev({ entryId: "e1", mediaId: "m1", type: "movie", kind: "movie_watch", date: "2026-03-02", minutes: 120, runtimeSource: "confirmed" }),
  ev({ entryId: "e1", mediaId: "m1", type: "movie", kind: "movie_watch", date: "2026-04-10", minutes: 120, runtimeSource: "confirmed", isRepeat: true }),
  ev({ entryId: "e2", mediaId: "m2", type: "anime", kind: "episode_watch", date: "2026-03-01", minutes: 24, runtimeSource: "estimated" }),
  ev({ entryId: "e2", mediaId: "m2", type: "anime", kind: "episode_watch", date: "2026-03-02", minutes: 24, runtimeSource: "confirmed" }),
  ev({ entryId: "e2", mediaId: "m2", type: "anime", kind: "episode_watch", date: "2026-03-03", minutes: null }),
  ev({ entryId: "e2", mediaId: "m2", type: "anime", kind: "completion", date: "2026-03-03", minutes: 0 }),
  ev({ entryId: "e4", mediaId: "m4", type: "manga", kind: "chapter_read", date: "2026-03-05", quantity: 12, minutes: 60 }),
];

describe("computeStats", () => {
  const all = computeStats({ entries, events, reviews: [{ id: "r", mediaId: "m1", rating: 8, date: "2026-03-02" }], range: { from: null, to: null }, today: "2026-04-10" });
  it("counts rewatches as separate events but unique titles once", () => {
    expect(all.consumption.totalCompletions).toBe(3);
    expect(all.consumption.uniqueCompleted).toBe(2);
    expect(all.consumption.rewatches).toBe(1);
    expect(all.consumption.byType.movie).toBe(2);
  });
  it("sums watch time from events, flags estimates and unknowns", () => {
    expect(all.consumption.watchMinutes).toBe(288);
    expect(all.consumption.estimatedWatchMinutes).toBe(24);
    expect(all.consumption.unknownRuntimeEvents).toBe(1);
    expect(all.consumption.watchMinutesByType.anime).toBe(48);
    expect(all.consumption.readingMinutes).toBe(60);
    expect(all.consumption.episodes).toBe(3);
    expect(all.consumption.chapters).toBe(12);
  });
  it("computes rates, ratings and preferences", () => {
    expect(all.consumption.backlog).toBe(1);
    expect(all.consumption.completionRate).toBe(66.7);
    expect(all.consumption.dropRate).toBe(33.3);
    expect(all.ratings.average).toBe(6.8);
    expect(all.ratings.highest[0]!.id).toBe("e2");
    expect(all.ratings.distribution.find((d) => d.rating === 9.5)!.count).toBe(1);
    expect(all.preferences.genres[0]).toEqual({ name: "Drama", count: 2, avgRating: 8.8 });
    expect(all.preferences.directors[0]!.name).toBe("Ava D");
    expect(all.preferences.actors[0]!.name).toBe("Sam");
    expect(all.preferences.studios[0]!.name).toBe("Studio X");
    expect(all.preferences.decades.map((d) => d.name)).toEqual(["1990s", "2010s"]);
    expect(all.habits.averageDaysToCompleteSeries).toBe(3);
    expect(all.habits.mostRewatched[0]).toMatchObject({ id: "e1", times: 2 });
    expect(all.habits.longestStreak).toBe(3);
    expect(all.reviewsWritten).toBe(1);
  });
  it("respects the period", () => {
    const april = computeStats({ entries, events, reviews: [], range: { from: "2026-04-01", to: "2026-04-30" }, today: "2026-04-10" });
    expect(april.consumption.totalCompletions).toBe(1);
    expect(april.consumption.watchMinutes).toBe(120);
    expect(april.consumption.averageDailyWatchMinutes).toBe(12);
    expect(april.ratings.count).toBe(1);
  });
});

describe("streaks", () => {
  it("finds current and longest streaks", () => {
    expect(streaks(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-10", "2026-01-11"], "2026-01-12")).toEqual({ current: 2, longest: 3, longestEnd: "2026-01-03" });
    expect(streaks([], "2026-01-12").current).toBe(0);
  });
});

describe("goals", () => {
  it("tracks progress from events", () => {
    const g = { id: "g", title: null, metric: "completed" as const, mediaType: "movie" as const, target: 4, startsOn: "2026-01-01", endsOn: "2026-12-31", baseline: null };
    const p = goalProgress(g, { events, reviewDates: [], backlogNow: 0 }, "2026-04-10");
    expect(p).toMatchObject({ current: 2, percent: 50, remaining: 2, done: false });
    expect(goalTitle(g)).toBe("Watch 4 movies");
    const b = goalProgress({ ...g, metric: "backlog_reduction", baseline: 30, target: 25 }, { events, reviewDates: [], backlogNow: 20 }, "2026-04-10");
    expect(b.current).toBe(10);
  });
});

describe("dates", () => {
  it("resolves periods and formats Australian dates", () => {
    expect(periodRange("month", "2026-04-10")).toEqual({ from: "2026-04-01", to: "2026-04-10" });
    expect(periodRange("year-2025", "2026-04-10")).toEqual({ from: "2025-01-01", to: "2025-12-31" });
    expect(startOfWeek("2026-12-17", 1)).toBe("2026-12-14");
    expect(formatDate("2026-04-05")).toBe("5 Apr 2026");
    expect(formatDate("2026-04-05", "dd/MM/yyyy")).toBe("05/04/2026");
  });
});

describe("tracking", () => {
  it("estimates remaining time and next status", () => {
    expect(remainingMinutes("tv", { runtime_minutes: 45, episode_count: 10 }, 4)).toBe(270);
    expect(remainingMinutes("movie", { runtime_minutes: 100, episode_count: null }, 0, 110)).toBe(110);
    expect(remainingMinutes("book", { runtime_minutes: null, episode_count: null }, 0)).toBeNull();
    expect(statusAfterProgress("in_progress", 12, 12)).toBe("completed");
    expect(statusAfterProgress("planned", 1, 12)).toBe("in_progress");
    expect(progressText("manga", 5, 100)).toBe("Chapter 5 of 100");
  });
});
