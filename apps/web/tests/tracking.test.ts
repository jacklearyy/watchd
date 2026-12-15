import { describe, expect, it } from "vitest";
import { ensureEntry, getEpisodes, loadEntry, logMovieWatch, refreshSeriesProgress, setReadProgress, setSeriesProgress, setStatus, watchNextEpisode } from "@/lib/tracking";
import { enabled, manualMedia, newUser } from "./helpers";

const events = async (db: any, entryId: string) =>
  ((await db.from("consumption_events").select("kind, minutes, runtime_source, is_repeat, run, quantity, occurred_on").eq("library_entry_id", entryId).order("created_at")).data ?? []) as any[];

describe.skipIf(!enabled)("tracking against Supabase", () => {
  it("logs movie viewings and rewatches as separate events", async () => {
    const { db, userId } = await newUser();
    const media = await manualMedia(db, userId, { type: "movie", title: "Heat", runtime_minutes: 170, runtime_source: "confirmed" });
    const { id } = await ensureEntry(db, userId, media);
    await setStatus(db, await loadEntry(db, id), "completed", "2026-01-01");
    await logMovieWatch(db, await loadEntry(db, id), "2026-02-01");
    const e = await loadEntry(db, id);
    expect(e.status).toBe("completed");
    expect(e.repeat_count).toBe(1);
    expect(e.completed_on).toBe("2026-02-01");
    const ev = await events(db, id);
    expect(ev.map((x) => [x.kind, x.minutes, x.is_repeat, x.run])).toEqual([
      ["movie_watch", 170, false, 1],
      ["movie_watch", 170, true, 2],
    ]);
  });

  it("tracks episodes, completes series and handles rewatch runs", async () => {
    const { db, userId } = await newUser();
    const media = await manualMedia(db, userId, { type: "anime", title: "Show", episode_count: 3, runtime_minutes: 24, runtime_source: "manual" });
    const { id } = await ensureEntry(db, userId, media);
    await watchNextEpisode(db, await loadEntry(db, id), "2026-03-01");
    let e = await loadEntry(db, id);
    expect(e.progress).toBe(1);
    expect(e.status).toBe("in_progress");
    expect(e.started_on).toBe("2026-03-01");
    expect((await getEpisodes(db, media)).length).toBe(3);

    await setSeriesProgress(db, e, 3, "2026-03-02");
    e = await loadEntry(db, id);
    expect(e.status).toBe("completed");
    expect(e.completed_on).toBe("2026-03-02");
    let ev = await events(db, id);
    expect(ev.filter((x) => x.kind === "episode_watch")).toHaveLength(3);
    expect(ev.filter((x) => x.kind === "completion")).toHaveLength(1);
    expect(ev.reduce((a, x) => a + (x.minutes ?? 0), 0)).toBe(72);

    // Un-watching the last episode reopens the series and removes the completion.
    await setSeriesProgress(db, e, 2, "2026-03-03");
    e = await loadEntry(db, id);
    expect(e.status).toBe("in_progress");
    expect((await events(db, id)).filter((x) => x.kind === "completion")).toHaveLength(0);
    await setStatus(db, e, "completed", "2026-03-04");

    // Rewatch: progress resets, new events are repeats in run 2, earlier ones kept.
    await setStatus(db, await loadEntry(db, id), "repeating", "2026-04-01");
    e = await loadEntry(db, id);
    expect(e.progress).toBe(0);
    expect(e.repeat_count).toBe(1);
    await watchNextEpisode(db, e, "2026-04-01");
    e = await loadEntry(db, id);
    expect(e.progress).toBe(1);
    ev = await events(db, id);
    expect(ev.filter((x) => x.kind === "episode_watch")).toHaveLength(4);
    expect(ev.filter((x) => x.run === 2 && x.is_repeat)).toHaveLength(1);
    await setStatus(db, e, "completed", "2026-04-02");
    e = await loadEntry(db, id);
    expect(e.status).toBe("completed");
    expect((await events(db, id)).filter((x) => x.kind === "completion" && x.is_repeat)).toHaveLength(1);
  });

  it("logs reading sessions as page deltas and completes books", async () => {
    const { db, userId } = await newUser();
    const media = await manualMedia(db, userId, { type: "book", title: "Dune", page_count: 600 });
    const { id } = await ensureEntry(db, userId, media);
    await setReadProgress(db, await loadEntry(db, id), 120, "2026-05-01", { minutes: 90 });
    await setReadProgress(db, await loadEntry(db, id), 100, "2026-05-02"); // correction, no event
    await setReadProgress(db, await loadEntry(db, id), 700, "2026-05-03"); // clamps to total
    const e = await loadEntry(db, id);
    expect(e.progress).toBe(600);
    expect(e.status).toBe("completed");
    const ev = await events(db, id);
    expect(ev.map((x) => [x.kind, x.quantity, x.minutes])).toEqual([
      ["pages_read", 120, 90],
      ["pages_read", 500, null],
      ["completion", 1, null],
    ]);
  });

  it("keeps users' data isolated", async () => {
    const a = await newUser();
    const b = await newUser();
    const media = await manualMedia(a.db, a.userId, { type: "movie", title: "Private" });
    const { id } = await ensureEntry(a.db, a.userId, media);
    await a.db.from("library_entries").update({ visibility: "private" }).eq("id", id);
    await expect(loadEntry(b.db, id)).rejects.toThrow();
    const { error } = await b.db.from("consumption_events").insert({ user_id: a.userId, library_entry_id: id, media_id: media, kind: "movie_watch" });
    expect(error).not.toBeNull();
    // Placeholder episodes can only be created for titles in your own library.
    const { error: rpcError } = await b.db.rpc("ensure_episodes", { p_media: media, p_upto: 10 });
    expect(rpcError).not.toBeNull();
  });

  it("refreshSeriesProgress is idempotent", async () => {
    const { db, userId } = await newUser();
    const media = await manualMedia(db, userId, { type: "tv", title: "Show", episode_count: 2 });
    const { id } = await ensureEntry(db, userId, media);
    await setSeriesProgress(db, await loadEntry(db, id), 2, "2026-01-01");
    await refreshSeriesProgress(db, id, "2026-01-02");
    expect((await events(db, id)).filter((x) => x.kind === "completion")).toHaveLength(1);
    expect((await events(db, id)).filter((x) => x.kind === "episode_watch").every((x) => x.minutes === null)).toBe(true);
  });
});
