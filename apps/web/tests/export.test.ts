import { describe, expect, it } from "vitest";
import { buildBackup, diaryRows, libraryRows } from "@/lib/export";
import { loadSampleData } from "@/lib/sample-data";
import { enabled, newUser } from "./helpers";

describe.skipIf(!enabled)("export", () => {
  it("backs up every table with episode references and exports readable rows", async () => {
    const { db, userId } = await newUser();
    await loadSampleData(db, userId, "2026-12-15");
    const backup = await buildBackup(db, userId);
    expect(backup.format).toBe("watchd-backup");
    expect(backup.library_entries.length).toBe(17);
    expect(backup.media.length).toBe(17);
    expect(backup.consumption_events.some((e: any) => e.episode?.episode_number)).toBe(true);
    expect(backup.lists.length).toBeGreaterThan(0);
    expect(backup.list_items.length).toBeGreaterThan(0);
    // Only this user's rows.
    expect(backup.library_entries.every((e: any) => e.user_id === userId)).toBe(true);

    const lib = await libraryRows(db, userId);
    expect(lib).toHaveLength(17);
    expect(lib[0]).toHaveProperty("title");
    expect(lib.every((r) => r.rating == null || (r.rating >= 1 && r.rating <= 10))).toBe(true);
    const diary = await diaryRows(db, userId);
    expect(diary.length).toBe(backup.consumption_events.length);
  });
});
