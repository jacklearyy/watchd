export type RuntimeSource = "confirmed" | "estimated" | "manual";

export interface Runtime {
  minutes: number;
  source: RuntimeSource;
}

/**
 * Total minutes for a set of consumption events. Each event (including
 * rewatches) counts once, so a movie watched twice counts its runtime twice.
 * Events with no known runtime contribute 0 and are reported as unknown.
 */
export function totalWatchMinutes(events: ReadonlyArray<{ runtime: Runtime | null }>): {
  minutes: number;
  estimatedMinutes: number;
  unknownCount: number;
} {
  let minutes = 0;
  let estimatedMinutes = 0;
  let unknownCount = 0;
  for (const e of events) {
    if (!e.runtime) {
      unknownCount++;
      continue;
    }
    minutes += e.runtime.minutes;
    if (e.runtime.source === "estimated") estimatedMinutes += e.runtime.minutes;
  }
  return { minutes, estimatedMinutes, unknownCount };
}

/** Pick the best runtime: a manual override wins, then confirmed metadata, then an estimate. */
export function resolveRuntime(
  override: number | null | undefined,
  confirmed: number | null | undefined,
  estimate: number | null | undefined,
): Runtime | null {
  if (override != null && override > 0) return { minutes: override, source: "manual" };
  if (confirmed != null && confirmed > 0) return { minutes: confirmed, source: "confirmed" };
  if (estimate != null && estimate > 0) return { minutes: estimate, source: "estimated" };
  return null;
}

export function formatDuration(totalMinutes: number): { days: number; hours: number; minutes: number } {
  const m = Math.max(0, Math.round(totalMinutes));
  return { days: Math.floor(m / 1440), hours: Math.floor((m % 1440) / 60), minutes: m % 60 };
}
