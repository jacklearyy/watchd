import { describe, expect, it, vi } from "vitest";
import { getDiscoverSection, getTmdbEpisodes, searchMedia, searchMusic } from "./index";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("TMDB episodes", () => {
  it("flattens seasons into episodes", async () => {
    const fetch = vi.fn(async (url: string) =>
      json({ episodes: [{ season_number: Number(url.match(/season\/(\d+)/)![1]), episode_number: 1, name: "Pilot", air_date: "2020-01-01", runtime: 50 }] }),
    );
    const eps = await getTmdbEpisodes("tv:1", 2, "t", { fetch: fetch as never });
    expect(eps).toEqual([
      { season: 1, episode: 1, title: "Pilot", airDate: "2020-01-01", runtimeMinutes: 50 },
      { season: 2, episode: 1, title: "Pilot", airDate: "2020-01-01", runtimeMinutes: 50 },
    ]);
  });
});

describe("book search fallback", () => {
  it("uses Google Books when Open Library fails", async () => {
    const fetch = vi.fn(async (url: string) =>
      url.includes("openlibrary") ? new Response("", { status: 404 }) : json({ items: [{ id: "g1", volumeInfo: { title: "Dune", publishedDate: "1965", authors: ["Frank Herbert"] } }] }),
    );
    const r = await searchMedia("dune", "book", { fetch: fetch as never });
    expect(r[0]).toMatchObject({ source: "googlebooks", externalId: "g1", year: 1965, synopsis: "by Frank Herbert" });
  });
});

describe("discover", () => {
  it("skips TMDB without a key and still returns AniList results", async () => {
    const fetch = vi.fn(async () => json({ data: { Page: { media: [{ id: 9, type: "ANIME", title: { romaji: "X" }, startDate: { year: 2024 } }] } } }));
    const r = await getDiscoverSection("anime", { fetch: fetch as never });
    expect(r).toHaveLength(1);
    expect(await getDiscoverSection("movies", { fetch: fetch as never })).toEqual([]);
  });
});

describe("MusicBrainz", () => {
  it("normalises albums with cover art", async () => {
    const fetch = vi.fn(async () => json({ "release-groups": [{ id: "rg1", title: "OK Computer", "first-release-date": "1997-05-21", "artist-credit": [{ name: "Radiohead" }] }] }));
    const r = await searchMusic("ok computer", "album", { fetch: fetch as never });
    expect(r[0]).toEqual({ kind: "album", mbid: "rg1", title: "OK Computer", artist: "Radiohead", year: 1997, coverUrl: "https://coverartarchive.org/release-group/rg1/front-250" });
  });
});

describe("tmdbGet credentials", () => {
  it("sends a read token as a bearer header and a v3 key as a query parameter", async () => {
    const { tmdbGet } = await import("./tmdb");
    const calls: { url: string; auth?: string }[] = [];
    const fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, auth: (init.headers as Record<string, string>).Authorization });
      return new Response("{}", { status: 200 });
    }) as typeof globalThis.fetch;
    await tmdbGet("https://api.themoviedb.org/3/x?a=1", " Bearer eyJabc.def ", { fetch });
    await tmdbGet("https://api.themoviedb.org/3/x?a=1", "0123456789abcdef0123456789abcdef\n", { fetch });
    expect(calls[0]).toEqual({ url: "https://api.themoviedb.org/3/x?a=1", auth: "Bearer eyJabc.def" });
    expect(calls[1]!.auth).toBeUndefined();
    expect(calls[1]!.url).toBe("https://api.themoviedb.org/3/x?a=1&api_key=0123456789abcdef0123456789abcdef");
  });
});

describe("director films", () => {
  it("finds the director by name and returns their films, most popular first", async () => {
    const { getTmdbDirectorFilms } = await import("./tmdb");
    const fetch = (async (url: string) => {
      if (url.includes("/search/person")) return new Response(JSON.stringify({ results: [{ id: 7, known_for_department: "Acting" }, { id: 525, known_for_department: "Directing" }] }));
      if (url.includes("/person/525/movie_credits"))
        return new Response(JSON.stringify({ crew: [
          { id: 1, title: "Small", job: "Director", popularity: 2, release_date: "2001-01-01" },
          { id: 2, title: "Big", job: "Director", popularity: 9, release_date: "2010-01-01" },
          { id: 2, title: "Big", job: "Writer", popularity: 9 },
          { id: 3, title: "Produced", job: "Producer", popularity: 50 },
        ] }));
      return new Response("{}", { status: 404 });
    }) as typeof globalThis.fetch;
    const films = await getTmdbDirectorFilms("Someone", "eyJtoken", { fetch });
    expect(films.map((f) => f.title)).toEqual(["Big", "Small"]);
    expect(films[0]).toMatchObject({ source: "tmdb", externalId: "movie:2", year: 2010 });
  });
});
