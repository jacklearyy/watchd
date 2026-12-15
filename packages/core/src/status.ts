import { MEDIA_TYPE_META, type MediaType } from "./media";

export const LIBRARY_STATUSES = [
  "planned",
  "in_progress",
  "completed",
  "on_hold",
  "dropped",
  "repeating",
] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];

const WATCH_LABELS: Record<LibraryStatus, string> = {
  planned: "Plan to Watch",
  in_progress: "Watching",
  completed: "Completed",
  on_hold: "On Hold",
  dropped: "Dropped",
  repeating: "Rewatching",
};

const READ_LABELS: Record<LibraryStatus, string> = {
  planned: "Plan to Read",
  in_progress: "Reading",
  completed: "Completed",
  on_hold: "On Hold",
  dropped: "Dropped",
  repeating: "Rereading",
};

/** Status label using terminology appropriate to the media type. */
export function statusLabel(status: LibraryStatus, type: MediaType): string {
  return MEDIA_TYPE_META[type].kind === "watch" ? WATCH_LABELS[status] : READ_LABELS[status];
}

export const PRIORITIES = ["very_high", "high", "medium", "low", "very_low"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = {
  very_high: "Very High",
  high: "High",
  medium: "Medium",
  low: "Low",
  very_low: "Very Low",
};

/** Label covering both watch and read media, e.g. "Watching / Reading". */
export function genericStatusLabel(status: LibraryStatus): string {
  const w = WATCH_LABELS[status];
  const r = READ_LABELS[status];
  return w === r ? w : `${w} / ${r.replace("Plan to ", "")}`;
}
