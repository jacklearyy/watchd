import "server-only";
import { addDays, daysBetween, ratingToStored, type LibraryStatus, type MediaType } from "@watchd/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureEntry, loadEntry, logMovieWatch, prepareEpisodes, setReadProgress, setSeriesProgress, setStatus } from "./tracking";

/**
 * Sample data lets new users explore the app. Every sample row is flagged
 * (`is_demo` on media, entries, reviews, lists and goals; `origin = 'demo'` on
 * events), shown with a "Sample" badge, and removed in one step without
 * touching anything the user logged themselves. Titles are fictional.
 */
type Sample = {
  type: MediaType;
  title: string;
  year: number;
  genres: string[];
  credits: { name: string; role: string }[];
  runtime?: number;
  episodes?: number;
  chapters?: number;
  pages?: number;
  status: LibraryStatus;
  rating?: number;
  progress?: number;
  daysAgo: number;
  rewatch?: number;
  review?: string;
  priority?: string;
};

const SAMPLES: Sample[] = [
  { type: "movie", title: "The Lighthouse Keeper's Daughter", year: 2019, genres: ["Drama", "Mystery"], credits: [{ name: "Mara Ellison", role: "Director" }, { name: "Jonah Reyes", role: "as Tom" }], runtime: 118, status: "completed", rating: 8.5, daysAgo: 12, rewatch: 1, review: "Quiet, patient and devastating in its final act. The sound design alone is worth it." },
  { type: "movie", title: "Neon Harbour", year: 2023, genres: ["Science Fiction", "Thriller"], credits: [{ name: "Kenji Arata", role: "Director" }, { name: "Jonah Reyes", role: "as Cole" }], runtime: 132, status: "completed", rating: 7, daysAgo: 40 },
  { type: "movie", title: "Paper Kites", year: 1998, genres: ["Comedy", "Drama"], credits: [{ name: "Mara Ellison", role: "Director" }], runtime: 101, status: "completed", rating: 9, daysAgo: 95, review: "A comfort film I come back to every winter." },
  { type: "movie", title: "Saltwater Requiem", year: 2021, genres: ["Horror"], credits: [{ name: "Dana Okafor", role: "Director" }], runtime: 97, status: "completed", rating: 5.5, daysAgo: 160 },
  { type: "movie", title: "The Last Tram Home", year: 2024, genres: ["Romance", "Drama"], credits: [{ name: "Kenji Arata", role: "Director" }], runtime: 109, status: "planned", daysAgo: 3, priority: "very_high" },
  { type: "movie", title: "Glass Orchard", year: 2016, genres: ["Fantasy"], credits: [{ name: "Ines Varga", role: "Director" }], runtime: 124, status: "planned", daysAgo: 20, priority: "medium" },
  { type: "tv", title: "Harbour Lights", year: 2020, genres: ["Drama", "Crime"], credits: [{ name: "Priya Nandakumar", role: "Creator" }], runtime: 52, episodes: 10, status: "completed", rating: 8, daysAgo: 70 },
  { type: "tv", title: "Small Town Signals", year: 2022, genres: ["Comedy"], credits: [{ name: "Owen Marsh", role: "Creator" }], runtime: 28, episodes: 16, status: "in_progress", progress: 9, daysAgo: 2 },
  { type: "tv", title: "The Cartographers", year: 2025, genres: ["Science Fiction", "Mystery"], credits: [{ name: "Ines Varga", role: "Creator" }], runtime: 58, episodes: 8, status: "planned", daysAgo: 10, priority: "high" },
  { type: "anime", title: "Skyward Lanterns", year: 2018, genres: ["Adventure", "Fantasy"], credits: [{ name: "Studio Hoshizora", role: "Studio" }], runtime: 24, episodes: 24, status: "completed", rating: 9.5, daysAgo: 130, review: "The best ending to a series I've seen in years. Episode 19 is perfect television." },
  { type: "anime", title: "Midnight Bento Club", year: 2023, genres: ["Slice of Life", "Comedy"], credits: [{ name: "Studio Kumo", role: "Studio" }], runtime: 23, episodes: 12, status: "in_progress", progress: 7, daysAgo: 1 },
  { type: "anime", title: "Iron Petal", year: 2021, genres: ["Action", "Drama"], credits: [{ name: "Studio Hoshizora", role: "Studio" }], runtime: 24, episodes: 13, status: "dropped", progress: 4, rating: 4, daysAgo: 200 },
  { type: "book", title: "The Weight of Rivers", year: 2017, genres: ["Literary Fiction"], credits: [{ name: "Harriet Cole", role: "Author" }], pages: 342, status: "completed", rating: 8, daysAgo: 55 },
  { type: "book", title: "A Field Guide to Small Hours", year: 2022, genres: ["Essays"], credits: [{ name: "Tomas Lind", role: "Author" }], pages: 228, status: "in_progress", progress: 96, daysAgo: 4 },
  { type: "book", title: "Ember and Ash", year: 2011, genres: ["Fantasy"], credits: [{ name: "Harriet Cole", role: "Author" }], pages: 512, status: "planned", daysAgo: 30, priority: "high" },
  { type: "manga", title: "Tidecaller", year: 2015, genres: ["Adventure", "Fantasy"], credits: [{ name: "Aoi Fujimura", role: "Author" }], chapters: 120, status: "in_progress", progress: 64, daysAgo: 6 },
  { type: "manga", title: "Quiet Kitchen", year: 2019, genres: ["Slice of Life"], credits: [{ name: "Ren Okada", role: "Author" }], chapters: 48, status: "completed", rating: 7.5, daysAgo: 110 },
];

export async function hasSampleData(db: SupabaseClient, userId: string) {
  const { count } = await db.from("library_entries").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_demo", true);
  return (count ?? 0) > 0;
}

export async function loadSampleData(db: SupabaseClient, userId: string, today: string) {
  if (await hasSampleData(db, userId)) return;
  const entryIds: string[] = [];
  for (const s of SAMPLES) {
    const { data: media, error } = await db
      .from("media_items")
      .insert({
        type: s.type,
        title: s.title,
        release_date: `${s.year}-01-01`,
        genres: s.genres,
        credits: s.credits,
        runtime_minutes: s.runtime ?? null,
        runtime_source: s.runtime ? "manual" : null,
        episode_count: s.episodes ?? null,
        season_count: s.episodes ? 1 : null,
        chapter_count: s.chapters ?? null,
        page_count: s.pages ?? null,
        synopsis: "Sample title created for exploring Watchd. It is not a real release.",
        is_manual: true,
        is_demo: true,
        created_by: userId,
      })
      .select("id")
      .single();
    if (error) throw error;
    await db.from("media_external_ids").insert({ media_id: media.id, source: "manual", external_id: media.id });
    const { id } = await ensureEntry(db, userId, media.id, {
      is_demo: true,
      priority: s.priority ?? null,
      rating: s.rating ? ratingToStored(s.rating) : null,
    });
    entryIds.push(id);
    await prepareEpisodes(db, id);
    const start = addDays(today, -s.daysAgo - (s.episodes ? Math.ceil(s.episodes / 3) : s.type === "book" || s.type === "manga" ? 14 : 0));
    const end = addDays(today, -s.daysAgo);
    let e = await loadEntry(db, id);
    if (s.type === "movie" && s.status === "completed") {
      await logMovieWatch(db, e, end, null, "demo");
      if (s.rewatch) await logMovieWatch(db, await loadEntry(db, id), addDays(end, 5), null, "demo");
    } else if (s.type === "tv" || s.type === "anime") {
      const target = s.status === "completed" ? s.episodes! : s.progress ?? 0;
      // Spread episodes over several days so the diary and streaks look realistic.
      for (let i = 1; i <= target; i++) {
        const day = addDays(start, Math.floor(((i - 1) * daysBetween(start, end)) / Math.max(1, target)));
        await setSeriesProgress(db, await loadEntry(db, id), i, day);
      }
      if (s.status === "dropped") await setStatus(db, await loadEntry(db, id), "dropped", end);
    } else if (s.type === "book" || s.type === "manga") {
      const target = s.status === "completed" ? (s.pages ?? s.chapters!) : s.progress ?? 0;
      const steps = 4;
      for (let i = 1; i <= steps && target > 0; i++) {
        e = await loadEntry(db, id);
        await setReadProgress(db, e, Math.round((target * i) / steps), addDays(start, Math.round((daysBetween(start, end) * i) / steps)), { minutes: s.type === "book" ? 35 : 20, origin: "demo" });
      }
    }
    await db.from("consumption_events").update({ origin: "demo" }).eq("library_entry_id", id);
    if (s.review) {
      await db.from("reviews").insert({
        user_id: userId,
        media_id: media.id,
        library_entry_id: id,
        rating: s.rating ? ratingToStored(s.rating) : null,
        body: s.review,
        visibility: "private",
        published_at: new Date(`${end}T12:00:00`).toISOString(),
        is_demo: true,
      });
    }
  }
  // Queue the high-priority backlog.
  const { data: planned } = await db.from("library_entries").select("id").eq("user_id", userId).eq("is_demo", true).eq("status", "planned").in("priority", ["very_high", "high"]);
  for (const [i, p] of (planned ?? []).entries()) await db.from("library_entries").update({ queue_position: 1000 + i }).eq("id", p.id);

  const { data: list } = await db.from("lists").insert({ user_id: userId, name: "Comfort picks (sample)", description: "A sample list. Lists can mix movies, shows, anime, books and manga.", is_ranked: true, visibility: "private", is_demo: true }).select("id").single();
  if (list) {
    const { data: ents } = await db.from("library_entries").select("media_id").in("id", entryIds).not("rating", "is", null).order("rating", { ascending: false }).limit(5);
    await db.from("list_items").insert((ents ?? []).map((x, i) => ({ list_id: list.id, media_id: x.media_id, position: i + 1 })));
  }
  const year = today.slice(0, 4);
  await db.from("goals").insert({ user_id: userId, metric: "completed", media_type: "movie", target: 50, starts_on: `${year}-01-01`, ends_on: `${year}-12-31`, is_demo: true });
}

/** Remove every sample row. User-created rows are never touched. */
export async function removeSampleData(db: SupabaseClient, userId: string) {
  await db.from("goals").delete().eq("user_id", userId).eq("is_demo", true);
  await db.from("lists").delete().eq("user_id", userId).eq("is_demo", true);
  await db.from("reviews").delete().eq("user_id", userId).eq("is_demo", true);
  await db.from("library_entries").delete().eq("user_id", userId).eq("is_demo", true);
  await db.from("media_items").delete().eq("created_by", userId).eq("is_demo", true).eq("is_manual", true);
}
