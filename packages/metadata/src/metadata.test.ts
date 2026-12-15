import { describe, expect, it, vi } from "vitest";
import { MetadataError, normaliseAniList, normaliseOpenLibrary, normaliseTmdb, searchMedia } from "./index";

describe("normalisers", () => {
  it("normalises TMDB movies and TV", () => {
    expect(normaliseTmdb({ id: 1, title: "Arrival", release_date: "2016-11-10", poster_path: "/p.jpg" }, "movie")).toMatchObject({
      externalId: "movie:1",
      type: "movie",
      title: "Arrival",
      year: 2016,
      posterUrl: "https://image.tmdb.org/t/p/w342/p.jpg",
    });
    expect(normaliseTmdb({ id: 2, name: "Bluey", first_air_date: "" }, "tv")).toMatchObject({ title: "Bluey", year: null });
  });

  it("prefers English titles from AniList and strips HTML", () => {
    const m = normaliseAniList({
      id: 5, type: "MANGA", title: { romaji: "Shingeki", english: "Attack on Titan" },
      startDate: { year: 2009 }, description: "A <i>giant</i> story<br>Line two",
    });
    expect(m).toMatchObject({ type: "manga", title: "Attack on Titan", year: 2009, synopsis: "A giant story\nLine two" });
  });

  it("normalises Open Library works", () => {
    expect(normaliseOpenLibrary({ key: "/works/OL1W", title: "Dune", cover_i: 9, author_name: ["Frank Herbert"] })).toMatchObject({
      externalId: "OL1W", type: "book", posterUrl: "https://covers.openlibrary.org/b/id/9-L.jpg", synopsis: "by Frank Herbert",
    });
  });
});

describe("searchMedia", () => {
  it("returns nothing for very short queries", async () => {
    expect(await searchMedia("a", "book", {})).toEqual([]);
  });

  it("reports missing TMDB credentials", async () => {
    await expect(searchMedia("arrival", "movie", {})).rejects.toBeInstanceOf(MetadataError);
  });

  it("retries once on rate limiting", async () => {
    const ok = new Response(JSON.stringify({ docs: [{ key: "/works/OL2W", title: "Emma" }] }), { status: 200 });
    const limited = new Response("", { status: 429, headers: { "retry-after": "0" } });
    const fetch = vi.fn().mockResolvedValueOnce(limited).mockResolvedValueOnce(ok);
    const results = await searchMedia("emma", "book", { fetch });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(results[0]?.title).toBe("Emma");
  });

  it("surfaces persistent errors with status", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("", { status: 500, headers: { "retry-after": "0" } }));
    await expect(searchMedia("emma", "book", { fetch })).rejects.toMatchObject({ status: 500 });
  });
});
