import { describe, expect, it } from "vitest";
import {
  formatDuration,
  genericStatusLabel,
  incrementProgress,
  progressPercent,
  ratingDescription,
  ratingToStored,
  resolveRuntime,
  statusLabel,
  totalWatchMinutes,
} from "./index";

describe("status labels", () => {
  it("uses watch terms for screen media and read terms for print", () => {
    expect(statusLabel("in_progress", "anime")).toBe("Watching");
    expect(statusLabel("planned", "book")).toBe("Plan to Read");
    expect(statusLabel("repeating", "manga")).toBe("Rereading");
    expect(statusLabel("repeating", "movie")).toBe("Rewatching");
    expect(genericStatusLabel("planned")).toBe("Plan to Watch / Read");
    expect(genericStatusLabel("completed")).toBe("Completed");
  });
});

describe("ratings", () => {
  it("accepts half points and describes them", () => {
    expect(ratingToStored(7.5)).toBe(15);
    expect(ratingDescription(7.5)).toBe("Good");
    expect(ratingDescription(10)).toBe("Masterpiece");
  });
  it("rejects invalid values", () => {
    expect(() => ratingToStored(0.5)).toThrow();
    expect(() => ratingToStored(7.3)).toThrow();
    expect(() => ratingToStored(11)).toThrow();
  });
});

describe("progress", () => {
  it("computes percentages and handles unknown totals", () => {
    expect(progressPercent(12, 24)).toBe(50);
    expect(progressPercent(30, 24)).toBe(100);
    expect(progressPercent(5, null)).toBeNull();
  });
  it("increments without passing the total", () => {
    expect(incrementProgress(11, 12)).toBe(12);
    expect(incrementProgress(12, 12)).toBe(12);
    expect(incrementProgress(3, null)).toBe(4);
  });
});

describe("runtime", () => {
  it("prefers manual, then confirmed, then estimated", () => {
    expect(resolveRuntime(100, 90, 80)).toEqual({ minutes: 100, source: "manual" });
    expect(resolveRuntime(null, 90, 80)).toEqual({ minutes: 90, source: "confirmed" });
    expect(resolveRuntime(null, null, 80)).toEqual({ minutes: 80, source: "estimated" });
    expect(resolveRuntime(null, null, null)).toBeNull();
  });
  it("counts every viewing, including rewatches, and flags estimates", () => {
    const movie = { runtime: { minutes: 120, source: "confirmed" as const } };
    const ep = { runtime: { minutes: 24, source: "estimated" as const } };
    expect(totalWatchMinutes([movie, movie, ep, { runtime: null }])).toEqual({
      minutes: 264,
      estimatedMinutes: 24,
      unknownCount: 1,
    });
  });
  it("formats durations", () => {
    expect(formatDuration(1500)).toEqual({ days: 1, hours: 1, minutes: 0 });
  });
});
