import { describe, expect, it } from "vitest";
import { detectDuplicates, guessMapping, importKey, parseAniList, parseCsv, parseGeneric, parseGoodreads, parseLetterboxd, parseMal, toCsv } from "./import";

describe("csv", () => {
  it("parses quotes, commas and newlines", () => {
    expect(parseCsv('a,b\n"x, y","he said ""hi""\nline2"\r\n')).toEqual([["a", "b"], ["x, y", 'he said "hi"\nline2']]);
  });
  it("round-trips", () => {
    const csv = toCsv([{ title: 'A "B", C', n: 1 }]);
    expect(parseCsv(csv)).toEqual([["title", "n"], ['A "B", C', "1"]]);
  });
});

describe("Letterboxd", () => {
  it("reads diary rows with half-star ratings and rewatches", () => {
    const rows = parseLetterboxd("Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-01-02,Heat,1995,x,4.5,Yes,\"crime, la\",2024-01-01\n");
    expect(rows[0]).toMatchObject({ type: "movie", title: "Heat", year: 1995, rating: 9, rewatch: true, watchedOn: "2024-01-01", tags: ["crime", "la"], status: "completed" });
  });
  it("treats watchlist exports as planned", () => {
    expect(parseLetterboxd("Date,Name,Year,Letterboxd URI\n2024-01-02,Heat,1995,x\n")[0]!.status).toBe("planned");
  });
});

describe("MyAnimeList", () => {
  it("reads the XML export", () => {
    const xml = `<myanimelist><anime><series_animedb_id>1</series_animedb_id><series_title><![CDATA[Cowboy Bebop]]></series_title><series_episodes>26</series_episodes><my_watched_episodes>26</my_watched_episodes><my_start_date>2020-01-01</my_start_date><my_finish_date>0000-00-00</my_finish_date><my_score>10</my_score><my_status>Completed</my_status><my_times_watched>0</my_times_watched></anime></myanimelist>`;
    expect(parseMal(xml)[0]).toMatchObject({ type: "anime", title: "Cowboy Bebop", externalSource: "mal", externalId: "1", rating: 10, progress: 26, total: 26, status: "completed", startedOn: "2020-01-01", completedOn: null });
  });
});

describe("AniList", () => {
  it("reads JSON lists", () => {
    const json = JSON.stringify({ lists: [{ entries: [{ status: "CURRENT", score: 85, progress: 3, media: { id: 5, type: "MANGA", title: { romaji: "Berserk" } } }] }] });
    expect(parseAniList(json)[0]).toMatchObject({ type: "manga", title: "Berserk", status: "in_progress", rating: 8.5, progress: 3, externalId: "5" });
  });
});

describe("Goodreads", () => {
  it("maps shelves and five-star ratings", () => {
    const csv = 'Book Id,Title,Author,ISBN,ISBN13,My Rating,Number of Pages,Original Publication Year,Date Read,Bookshelves,Exclusive Shelf,My Review,Read Count\n1,Dune,Frank Herbert,"=""0441013597""","=""9780441013593""",5,604,1965,2023/05/01,"sci-fi, read",read,,1\n';
    expect(parseGoodreads(csv)[0]).toMatchObject({ type: "book", title: "Dune", rating: 10, total: 604, progress: 604, completedOn: "2023-05-01", status: "completed", externalId: "9780441013593", tags: ["sci-fi"] });
  });
});

describe("generic", () => {
  it("guesses a mapping and validates", () => {
    const csv = "Name,Type,Score,Date\nAlien,movie,8,01/02/2020\nBad,book,42,nope\n";
    const map = guessMapping(["Name", "Type", "Score", "Date"]);
    const rows = parseGeneric(csv, map);
    expect(rows[0]).toMatchObject({ title: "Alien", type: "movie", rating: 8, completedOn: "2020-02-01" });
    expect(rows[1]!.errors.length).toBe(2);
  });
  it("detects duplicates in the file and the library", () => {
    const rows = parseGeneric("title,type,year\nAlien,movie,1979\nAlien,movie,1979\nHeat,movie,1995\n", { title: "title", type: "type", year: "year" });
    const res = detectDuplicates(rows, new Set([importKey({ type: "movie", title: "heat!", year: 1995 })]));
    expect(res.map((r) => r.duplicate)).toEqual([null, "file", "library"]);
  });
});
