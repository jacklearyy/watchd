import { daysBetween, inRange, type ISODate } from "./dates";
import { MEDIA_TYPE_META, type MediaType } from "./media";
import { isCompletionEvent, type StatEvent } from "./stats";

export const GOAL_METRICS = ["completed", "episodes", "chapters", "pages", "minutes", "backlog_reduction", "reviews"] as const;
export type GoalMetric = (typeof GOAL_METRICS)[number];

export interface Goal {
  id: string;
  title: string | null;
  metric: GoalMetric;
  mediaType: MediaType | null;
  target: number;
  startsOn: ISODate;
  endsOn: ISODate;
  baseline: number | null;
}

export interface GoalProgress {
  current: number;
  percent: number;
  remaining: number;
  daysLeft: number;
  /** Needed per remaining day (or null when finished or past). */
  perDayNeeded: number | null;
  onTrack: boolean;
  done: boolean;
}

/** Progress of a goal, computed only from stored events, reviews and backlog size. */
export function goalProgress(
  goal: Goal,
  data: { events: ReadonlyArray<StatEvent>; reviewDates: ReadonlyArray<{ date: ISODate; type: MediaType }>; backlogNow: number },
  today: ISODate,
): GoalProgress {
  const range = { from: goal.startsOn, to: goal.endsOn };
  const events = data.events.filter((e) => inRange(e.date, range) && (goal.mediaType == null || e.type === goal.mediaType));
  let current = 0;
  switch (goal.metric) {
    case "completed":
      current = events.filter(isCompletionEvent).length;
      break;
    case "episodes":
      current = events.filter((e) => e.kind === "episode_watch").reduce((a, e) => a + e.quantity, 0);
      break;
    case "chapters":
      current = events.filter((e) => e.kind === "chapter_read").reduce((a, e) => a + e.quantity, 0);
      break;
    case "pages":
      current = events.filter((e) => e.kind === "pages_read").reduce((a, e) => a + e.quantity, 0);
      break;
    case "minutes":
      current = events.filter((e) => e.kind === "movie_watch" || e.kind === "episode_watch").reduce((a, e) => a + (e.minutes ?? 0), 0);
      break;
    case "reviews":
      current = data.reviewDates.filter((r) => inRange(r.date, range) && (goal.mediaType == null || r.type === goal.mediaType)).length;
      break;
    case "backlog_reduction":
      current = Math.max(0, (goal.baseline ?? data.backlogNow) - data.backlogNow);
      break;
  }
  const percent = Math.min(100, Math.round((current / goal.target) * 1000) / 10);
  const remaining = Math.max(0, goal.target - current);
  const daysLeft = Math.max(0, daysBetween(today, goal.endsOn) + (today <= goal.endsOn ? 1 : 0));
  const totalDays = Math.max(1, daysBetween(goal.startsOn, goal.endsOn) + 1);
  const elapsed = Math.min(totalDays, Math.max(0, daysBetween(goal.startsOn, today) + 1));
  const expected = (goal.target * elapsed) / totalDays;
  return {
    current,
    percent,
    remaining,
    daysLeft,
    perDayNeeded: remaining > 0 && daysLeft > 0 ? Math.round((remaining / daysLeft) * 10) / 10 : null,
    onTrack: current >= expected,
    done: current >= goal.target,
  };
}

/** Default title for a goal, e.g. "Watch 100 movies" or "Read 1,000 chapters". */
export function goalTitle(g: Pick<Goal, "metric" | "mediaType" | "target" | "title">): string {
  if (g.title) return g.title;
  const n = g.target.toLocaleString("en-AU");
  const t = g.mediaType ? MEDIA_TYPE_META[g.mediaType] : null;
  switch (g.metric) {
    case "completed":
      if (!t) return `Complete ${n} titles`;
      return `${t.kind === "watch" ? (g.mediaType === "movie" ? "Watch" : "Complete") : "Read"} ${n} ${(g.target === 1 ? t.label : t.plural).toLowerCase()}`;
    case "episodes":
      return `Watch ${n} episodes`;
    case "chapters":
      return `Read ${n} chapters`;
    case "pages":
      return `Read ${n} pages`;
    case "minutes":
      return `Watch ${Math.round(g.target / 60).toLocaleString("en-AU")} hours`;
    case "reviews":
      return `Write ${n} reviews`;
    case "backlog_reduction":
      return `Reduce the watchlist by ${n} titles`;
  }
}

export const GOAL_METRIC_LABELS: Record<GoalMetric, string> = {
  completed: "Titles completed",
  episodes: "Episodes watched",
  chapters: "Chapters read",
  pages: "Pages read",
  minutes: "Minutes watched",
  backlog_reduction: "Watchlist reduction",
  reviews: "Reviews written",
};
