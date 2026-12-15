import { computeStats } from "@watchd/core";
import { describe, expect, it } from "vitest";
import { hasSampleData, loadSampleData, removeSampleData } from "@/lib/sample-data";
import { enabled, manualMedia, newUser } from "./helpers";
import { ensureEntry } from "@/lib/tracking";

describe.skipIf(!enabled)("sample data", () => {
  it("loads flagged rows and removes only those", async () => {
    const { db, userId } = await newUser();
    const own = await manualMedia(db, userId, { type: "movie", title: "Mine" });
    await ensureEntry(db, userId, own);
    await loadSampleData(db, userId, "2026-12-15");
    expect(await hasSampleData(db, userId)).toBe(true);
    const { data: events } = await db.from("consumption_events").select("origin, kind, minutes").eq("user_id", userId);
    expect(events!.length).toBeGreaterThan(50);
    expect(events!.every((e) => e.origin === "demo")).toBe(true);
    const { count: completions } = await db.from("consumption_events").select("id", { count: "exact", head: true }).eq("user_id", userId).in("kind", ["movie_watch", "completion"]);
    expect(completions).toBe(9); // 4 movies + 1 rewatch + 2 series + 1 book + 1 manga
    await removeSampleData(db, userId);
    expect(await hasSampleData(db, userId)).toBe(false);
    const { data: left } = await db.from("library_entries").select("media_id").eq("user_id", userId);
    expect(left).toEqual([{ media_id: own }]);
    const { count } = await db.from("media_items").select("id", { count: "exact", head: true }).eq("created_by", userId);
    expect(count).toBe(1);
  });
});

describe.skipIf(!process.env.SEED_EMAIL || !enabled)("seed a browsable account", () => {
  it("creates the account with sample data", async () => {
    const { admin } = await import("./helpers");
    const { createClient } = await import("@supabase/supabase-js");
    const email = process.env.SEED_EMAIL!;
    await admin().auth.admin.createUser({ email, password: "correct-horse-battery-staple", email_confirm: true });
    const db = createClient(process.env.SUPABASE_TEST_URL!, process.env.SUPABASE_TEST_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    const { data } = await db.auth.signInWithPassword({ email, password: "correct-horse-battery-staple" });
    await loadSampleData(db, data.user!.id, new Date().toISOString().slice(0, 10));
    expect(computeStats).toBeTypeOf("function");
  });
});
