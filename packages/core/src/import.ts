import { isValidRating } from "./rating";
import { isMediaType, type MediaType } from "./media";
import { LIBRARY_STATUSES, type LibraryStatus } from "./status";

/** A row ready to import, normalised from any supported format. */
export interface ImportRow {
  line: number;
  type: MediaType;
  title: string;
  year: number | null;
  status: LibraryStatus;
  rating: number | null; // 1–10, half points
  watchedOn: string | null; // yyyy-mm-dd
  startedOn: string | null;
  completedOn: string | null;
  progress: number | null;
  total: number | null;
  rewatch: boolean;
  review: string | null;
  tags: string[];
  externalSource: "anilist" | "mal" | "tmdb" | "openlibrary" | "isbn" | null;
  externalId: string | null;
  errors: string[];
}

export type ImportFormat = "letterboxd" | "mal" | "anilist" | "goodreads" | "generic";

/** RFC 4180 CSV parser: quoted fields, escaped quotes, CRLF and newlines in quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

/** Parse CSV into objects keyed by header. */
export function csvObjects(text: string): { headers: string[]; records: Record<string, string>[] } {
  const [headers = [], ...rest] = parseCsv(text);
  const h = headers.map((x) => x.trim());
  return { headers: h, records: rest.map((r) => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? "").trim()]))) };
}

export function toCsv(rows: ReadonlyArray<Record<string, unknown>>, headers?: string[]): string {
  const cols = headers ?? [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (v: unknown) => {
    if (v == null) return "";
    const s = Array.isArray(v) ? v.join("; ") : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

function isoDate(v: string | undefined | null): string | null {
  if (!v) return null;
  const s = v.trim();
  if (!s || s.startsWith("0000")) return null;
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // dd/mm/yyyy (Australian)
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return null;
}

function num(v: string | undefined | null): number | null {
  if (v == null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function rating(v: number | null, scale: 5 | 10): number | null {
  if (v == null || v <= 0) return null;
  const r = Math.round((scale === 5 ? v * 2 : v) * 2) / 2;
  return isValidRating(r) ? r : null;
}

function blank(line: number, type: MediaType, title: string): ImportRow {
  return {
    line, type, title, year: null, status: "completed", rating: null, watchedOn: null, startedOn: null,
    completedOn: null, progress: null, total: null, rewatch: false, review: null, tags: [],
    externalSource: null, externalId: null, errors: title ? [] : ["Missing title"],
  };
}

/** Letterboxd export: diary.csv, ratings.csv, watched.csv, watchlist.csv or reviews.csv. */
export function parseLetterboxd(text: string): ImportRow[] {
  const { headers, records } = csvObjects(text);
  const isWatchlist = !headers.includes("Rating") && !headers.includes("Watched Date") && !headers.includes("Review");
  return records.map((r, i) => {
    const row = blank(i + 2, "movie", r["Name"] ?? "");
    row.year = num(r["Year"]);
    row.rating = rating(num(r["Rating"]), 5);
    row.watchedOn = isoDate(r["Watched Date"]) ?? (isWatchlist ? null : isoDate(r["Date"]));
    row.completedOn = row.watchedOn;
    row.status = isWatchlist ? "planned" : "completed";
    row.rewatch = (r["Rewatch"] ?? "").toLowerCase() === "yes";
    row.review = r["Review"] || null;
    row.tags = (r["Tags"] ?? "").split(",").map((t) => t.trim()).filter(Boolean);
    return row;
  });
}

const MAL_STATUS: Record<string, LibraryStatus> = {
  watching: "in_progress", reading: "in_progress", completed: "completed", "on-hold": "on_hold",
  dropped: "dropped", "plan to watch": "planned", "plan to read": "planned",
};

function xmlTag(block: string, tag: string): string | null {
  const m = block.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`));
  return m ? m[1]!.trim() : null;
}

/** MyAnimeList XML export (anime or manga list). */
export function parseMal(text: string): ImportRow[] {
  const blocks = [...text.matchAll(/<(anime|manga)>([\s\S]*?)<\/\1>/g)];
  return blocks.map(([, kind, b], i) => {
    const type: MediaType = kind === "manga" ? "manga" : "anime";
    const row = blank(i + 1, type, xmlTag(b!, type === "anime" ? "series_title" : "manga_title") ?? "");
    const id = xmlTag(b!, type === "anime" ? "series_animedb_id" : "manga_mangadb_id");
    if (id) {
      row.externalSource = "mal";
      row.externalId = id;
    }
    row.status = MAL_STATUS[(xmlTag(b!, "my_status") ?? "").toLowerCase()] ?? "planned";
    row.rating = rating(num(xmlTag(b!, "my_score")), 10);
    row.startedOn = isoDate(xmlTag(b!, "my_start_date"));
    row.completedOn = isoDate(xmlTag(b!, "my_finish_date"));
    row.progress = num(xmlTag(b!, type === "anime" ? "my_watched_episodes" : "my_read_chapters"));
    row.total = num(xmlTag(b!, type === "anime" ? "series_episodes" : "manga_chapters")) || null;
    row.rewatch = num(xmlTag(b!, type === "anime" ? "my_times_watched" : "my_times_read"))! > 0;
    row.tags = (xmlTag(b!, "my_tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean);
    row.review = xmlTag(b!, "my_comments") || null;
    return row;
  });
}

const ANILIST_STATUS: Record<string, LibraryStatus> = {
  CURRENT: "in_progress", COMPLETED: "completed", PAUSED: "on_hold", DROPPED: "dropped", PLANNING: "planned", REPEATING: "repeating",
};

/**
 * AniList export: either the GDPR JSON export (lists[].entries[]) or the
 * MAL-compatible XML AniList produces, which is handled by parseMal.
 */
export function parseAniList(text: string): ImportRow[] {
  if (text.trimStart().startsWith("<")) return parseMal(text);
  const data = JSON.parse(text);
  const lists: any[] = data?.lists ?? data?.MediaListCollection?.lists ?? [];
  const rows: ImportRow[] = [];
  for (const list of lists) {
    for (const e of list.entries ?? []) {
      const m = e.media ?? {};
      const type: MediaType = (m.type ?? list.type ?? "").toUpperCase() === "MANGA" ? "manga" : "anime";
      const title = m.title?.english || m.title?.romaji || e.title || "";
      const row = blank(rows.length + 1, type, title);
      const id = m.id ?? e.mediaId ?? e.media_id;
      if (id) {
        row.externalSource = "anilist";
        row.externalId = String(id);
      }
      row.status = ANILIST_STATUS[String(e.status ?? "").toUpperCase()] ?? "planned";
      const score = num(String(e.score ?? ""));
      row.rating = rating(score != null && score > 10 ? score / 10 : score, 10);
      row.progress = num(String(e.progress ?? ""));
      const d = (x: any) => (x?.year ? `${x.year}-${String(x.month ?? 1).padStart(2, "0")}-${String(x.day ?? 1).padStart(2, "0")}` : isoDate(x));
      row.startedOn = d(e.startedAt ?? e.started_at);
      row.completedOn = d(e.completedAt ?? e.completed_at);
      row.rewatch = (e.repeat ?? 0) > 0;
      row.review = e.notes || null;
      rows.push(row);
    }
  }
  return rows;
}

/** Goodreads library export CSV. */
export function parseGoodreads(text: string): ImportRow[] {
  const { records } = csvObjects(text);
  const shelf: Record<string, LibraryStatus> = { read: "completed", "currently-reading": "in_progress", "to-read": "planned" };
  return records.map((r, i) => {
    const row = blank(i + 2, "book", r["Title"] ?? "");
    const isbn = (r["ISBN13"] || r["ISBN"] || "").replace(/[^0-9X]/gi, "");
    if (isbn) {
      row.externalSource = "isbn";
      row.externalId = isbn;
    }
    row.year = num(r["Original Publication Year"]) ?? num(r["Year Published"]);
    row.status = shelf[(r["Exclusive Shelf"] ?? "").toLowerCase()] ?? "planned";
    row.rating = rating(num(r["My Rating"]), 5);
    row.completedOn = isoDate(r["Date Read"]);
    row.total = num(r["Number of Pages"]);
    row.progress = row.status === "completed" ? row.total : null;
    row.rewatch = (num(r["Read Count"]) ?? 0) > 1;
    row.review = r["My Review"] || null;
    row.tags = (r["Bookshelves"] ?? "").split(",").map((t) => t.trim()).filter((t) => t && !shelf[t]);
    return row;
  });
}

/** Field mapping for generic CSV: Watchd field → CSV header. */
export type FieldMapping = Partial<Record<"title" | "type" | "year" | "status" | "rating" | "date" | "progress" | "review" | "tags", string>>;

export const GENERIC_FIELDS = ["title", "type", "year", "status", "rating", "date", "progress", "review", "tags"] as const;

/** Guess a mapping from common header names. */
export function guessMapping(headers: string[]): FieldMapping {
  const find = (...names: string[]) => headers.find((h) => names.includes(h.toLowerCase().trim()));
  return {
    title: find("title", "name"),
    type: find("type", "media type", "category"),
    year: find("year", "release year"),
    status: find("status", "shelf"),
    rating: find("rating", "score", "my rating"),
    date: find("date", "watched date", "date read", "completed", "finished"),
    progress: find("progress", "episodes", "chapters", "pages"),
    review: find("review", "notes"),
    tags: find("tags"),
  };
}

const STATUS_WORDS: Record<string, LibraryStatus> = {
  planned: "planned", "plan to watch": "planned", "plan to read": "planned", "to-read": "planned", watchlist: "planned",
  watching: "in_progress", reading: "in_progress", in_progress: "in_progress", "currently-reading": "in_progress", current: "in_progress",
  completed: "completed", watched: "completed", read: "completed", finished: "completed",
  on_hold: "on_hold", "on hold": "on_hold", paused: "on_hold", dropped: "dropped",
  rewatching: "repeating", rereading: "repeating", repeating: "repeating",
};

export function parseGeneric(text: string, mapping: FieldMapping, defaultType: MediaType = "movie", ratingScale: 5 | 10 = 10): ImportRow[] {
  const { records } = csvObjects(text);
  const get = (r: Record<string, string>, f: keyof FieldMapping) => (mapping[f] ? r[mapping[f]!] ?? "" : "");
  return records.map((r, i) => {
    const rawType = get(r, "type").toLowerCase().replace(/s$/, "").replace("tv show", "tv").replace("series", "tv");
    const type = isMediaType(rawType) ? rawType : defaultType;
    const row = blank(i + 2, type, get(r, "title"));
    row.year = num(get(r, "year"));
    const st = get(r, "status").toLowerCase();
    row.status = (LIBRARY_STATUSES as readonly string[]).includes(st) ? (st as LibraryStatus) : STATUS_WORDS[st] ?? "completed";
    const rawRating = num(get(r, "rating"));
    row.rating = rating(rawRating, ratingScale);
    if (rawRating != null && rawRating > 0 && row.rating == null) row.errors.push(`Rating "${get(r, "rating")}" is outside 1–10`);
    const date = get(r, "date");
    row.completedOn = isoDate(date);
    if (date && !row.completedOn) row.errors.push(`Unrecognised date "${date}"`);
    if (row.status === "completed") row.watchedOn = row.completedOn;
    row.progress = num(get(r, "progress"));
    row.review = get(r, "review") || null;
    row.tags = get(r, "tags").split(/[;,]/).map((t) => t.trim()).filter(Boolean);
    return row;
  });
}

/** Normalised key for duplicate detection: type + title + year. */
export function importKey(r: { type: MediaType; title: string; year: number | null }): string {
  const t = r.title.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return `${r.type}|${t}|${r.year ?? ""}`;
}

/**
 * Mark duplicates within the file (kept as rewatches for Letterboxd diaries)
 * and against titles already in the library.
 */
export function detectDuplicates(rows: ImportRow[], existingKeys: Set<string>): (ImportRow & { duplicate: "library" | "file" | null })[] {
  const seen = new Set<string>();
  return rows.map((r) => {
    const k = importKey(r);
    const kNoYear = importKey({ ...r, year: null });
    let duplicate: "library" | "file" | null = null;
    if (existingKeys.has(k) || existingKeys.has(kNoYear)) duplicate = "library";
    else if (seen.has(k)) duplicate = "file";
    seen.add(k);
    return { ...r, duplicate };
  });
}
