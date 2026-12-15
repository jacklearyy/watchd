import { describe, expect, it } from "vitest";
import { DEFAULT_DASHBOARD_PREFS, greeting, normaliseDashboardPrefs } from "./dashboard";

describe("dashboard prefs", () => {
  it("defaults for missing or broken input", () => {
    expect(normaliseDashboardPrefs(null)).toEqual(DEFAULT_DASHBOARD_PREFS);
    expect(normaliseDashboardPrefs("nope")).toEqual(DEFAULT_DASHBOARD_PREFS);
  });
  it("keeps a saved order, drops unknown keys and appends new sections", () => {
    const p = normaliseDashboardPrefs({ order: ["goals", "bogus", "stats", "goals"], hidden: ["trending", "x"], density: "compact", autoRotate: false, types: ["anime", "game"] });
    expect(p.order.slice(0, 2)).toEqual(["goals", "stats"]);
    expect(p.order).toHaveLength(DEFAULT_DASHBOARD_PREFS.order.length);
    expect(p.hidden).toEqual(["trending"]);
    expect(p).toMatchObject({ density: "compact", autoRotate: false, types: ["anime"] });
  });
  it("greets by time of day", () => {
    expect([greeting(2), greeting(9), greeting(13), greeting(20)]).toEqual(["Good evening", "Good morning", "Good afternoon", "Good evening"]);
  });
});
