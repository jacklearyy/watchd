/** Completion percentage, clamped to 0–100. Returns null when the total is unknown. */
export function progressPercent(current: number, total: number | null | undefined): number | null {
  if (total == null || total <= 0) return null;
  const pct = (Math.max(0, current) / total) * 100;
  return Math.min(100, Math.round(pct * 10) / 10);
}

/** Next value for a quick "+1" increment, never exceeding a known total. */
export function incrementProgress(current: number, total: number | null | undefined): number {
  const next = Math.max(0, current) + 1;
  return total != null && total > 0 ? Math.min(next, total) : next;
}
