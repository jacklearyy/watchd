import { MEDIA_TYPE_META, formatDate, storedToRating } from "@watchd/core";
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { Poster } from "@/components/media/poster";
import { Badge } from "@/components/ui/badge";
import { getCurrentUser } from "@/lib/auth";
import { loadMediaView, type MediaView } from "@/lib/media-view";
import { getOwnProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { getEpisodes, loadEntry, watchedEpisodeIds, type EntryRow, type EpisodeRow } from "@/lib/tracking";
import { userToday } from "@/lib/today";
import { AddPanel } from "./add-panel";
import { EpisodeChecklist } from "./episode-checklist";
import { HistoryList, type HistoryEvent } from "./history";
import { ReviewSection, type ReviewRow } from "./reviews";
import { TrackingPanel } from "./tracking-panel";

const load = cache(loadMediaView);

export async function generateMetadata({ params }: PageProps<"/media/[source]/[id]">): Promise<Metadata> {
  const { source, id } = await params;
  const d = await load(source, id);
  return { title: d.title, description: d.synopsis?.slice(0, 160) };
}

function formatLength(d: MediaView) {
  const parts: string[] = [];
  if (d.type === "movie" && d.runtimeMinutes) parts.push(`${d.runtimeMinutes} min`);
  if (d.seasonCount) parts.push(`${d.seasonCount} season${d.seasonCount === 1 ? "" : "s"}`);
  if (d.episodeCount) parts.push(`${d.episodeCount} episodes`);
  if (d.type !== "movie" && d.runtimeMinutes) parts.push(`${d.runtimeIsEstimate ? "~" : ""}${d.runtimeMinutes} min per episode`);
  if (d.chapterCount) parts.push(`${d.chapterCount} chapters`);
  if (d.volumeCount) parts.push(`${d.volumeCount} volumes`);
  if (d.pageCount) parts.push(`${d.pageCount} pages`);
  return parts.join(" · ");
}

function youtubeId(url: string | null) {
  return url?.match(/[?&]v=([\w-]{6,})/)?.[1] ?? null;
}

export default async function MediaPage({ params }: PageProps<"/media/[source]/[id]">) {
  const { source, id } = await params;
  const d = await load(source, id);
  const user = await getCurrentUser();
  const today = await userToday();

  let entry: EntryRow | null = null;
  let episodes: EpisodeRow[] = [];
  let watched = new Set<string>();
  let history: HistoryEvent[] = [];
  let reviews: ReviewRow[] = [];
  let lists: { id: string; name: string; has: boolean }[] = [];
  let dateFormat: Parameters<typeof formatDate>[1] = "d MMM yyyy";

  if (user) {
    const db = await createClient();
    const profile = await getOwnProfile(user.id);
    if (profile) dateFormat = profile.date_format;
    const [{ data: ownLists }] = await Promise.all([db.from("lists").select("id, name, list_items(media_id)").eq("user_id", user.id).order("updated_at", { ascending: false })]);
    lists = (ownLists ?? []).map((l: any) => ({ id: l.id, name: l.name, has: d.mediaId ? l.list_items.some((i: any) => i.media_id === d.mediaId) : false }));
    if (d.mediaId) {
      const { data: e } = await db.from("library_entries").select("id").eq("media_id", d.mediaId).eq("user_id", user.id).maybeSingle();
      if (e) {
        entry = await loadEntry(db, e.id);
        const [eps, w, { data: evs }, { data: revs }] = await Promise.all([
          d.type === "tv" || d.type === "anime" ? getEpisodes(db, d.mediaId) : Promise.resolve([]),
          d.type === "tv" || d.type === "anime" ? watchedEpisodeIds(db, entry) : Promise.resolve(new Set<string>()),
          db
            .from("consumption_events")
            .select("id, kind, occurred_on, quantity, minutes, runtime_source, is_repeat, run, note, episode:media_episodes(season_number, episode_number)")
            .eq("library_entry_id", entry.id)
            .order("occurred_on", { ascending: false })
            .order("created_at", { ascending: false })
            .limit(200),
          db.from("reviews").select("*").eq("media_id", d.mediaId).eq("user_id", user.id).order("created_at", { ascending: false }),
        ]);
        episodes = eps;
        watched = w;
        history = (evs ?? []) as unknown as HistoryEvent[];
        reviews = (revs ?? []) as ReviewRow[];
      }
    }
  }

  const length = formatLength(d);
  const people = d.credits.slice(0, 16);
  const yt = youtubeId(d.trailerUrl);
  const meta = MEDIA_TYPE_META[d.type];

  return (
    <article className="-mx-4 -mt-6 md:-mx-6">
      <div className="relative h-56 overflow-hidden bg-surface-raised md:h-80">
        {(d.backdropUrl || d.posterUrl) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={(d.backdropUrl ?? d.posterUrl)!} alt="" className={d.backdropUrl ? "size-full object-cover opacity-60" : "size-full scale-110 object-cover opacity-30 blur-2xl"} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
      </div>

      <div className="relative mx-auto -mt-28 grid max-w-6xl gap-8 px-4 md:-mt-40 md:grid-cols-[220px_1fr] md:px-6">
        <aside className="space-y-4">
          <div className="mx-auto w-40 md:w-full">
            <Poster src={d.posterUrl} alt={d.title} className="shadow-2xl" />
          </div>
        </aside>

        <div className="min-w-0 space-y-6 pt-2 md:pt-24">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium uppercase tracking-wider text-accent">{meta.label}</p>
              {d.isManual && <Badge tone="muted">Manual entry</Badge>}
              {d.offline && <Badge tone="muted" title="The metadata service is unavailable; showing the saved copy.">Saved copy</Badge>}
            </div>
            <h1 className="text-3xl font-semibold tracking-tight">{d.title}</h1>
            {d.altTitles.length > 0 && <p className="mt-1 text-sm text-muted">{d.altTitles.slice(0, 3).join(" · ")}</p>}
            <p className="mt-2 text-sm text-muted">
              {[d.releaseDate ? formatDate(d.releaseDate, dateFormat) : d.year, length, d.status].filter(Boolean).join(" · ")}
            </p>
            {d.nextRelease && d.nextRelease.date >= today && (
              <p className="mt-1 text-sm">
                <span className="text-accent">Next:</span> {d.nextRelease.label} on {formatDate(d.nextRelease.date, dateFormat)}
              </p>
            )}
          </header>

          {user ? (
            entry ? (
              <TrackingPanel
                entry={{
                  id: entry.id,
                  status: entry.status,
                  rating: entry.rating == null ? null : storedToRating(entry.rating),
                  progress: entry.progress,
                  progressVolume: entry.progress_volume,
                  repeatCount: entry.repeat_count,
                  isFavourite: entry.is_favourite,
                  startedOn: entry.started_on,
                  completedOn: entry.completed_on,
                  plannedStartOn: entry.planned_start_on,
                  priority: entry.priority,
                  notes: entry.notes,
                  tags: entry.tags,
                  runtimeOverride: entry.runtime_override_minutes,
                  visibility: entry.visibility,
                  queued: entry.queue_position != null,
                }}
                media={{
                  id: d.mediaId!,
                  type: d.type,
                  title: d.title,
                  runtimeMinutes: d.runtimeMinutes,
                  runtimeIsEstimate: d.runtimeIsEstimate,
                  total: d.type === "book" ? d.pageCount : d.type === "manga" ? d.chapterCount : d.episodeCount ?? (episodes.length || null),
                  volumeCount: d.volumeCount,
                  isManual: d.isManual && d.createdBy === user.id,
                }}
                lists={lists}
                today={today}
              />
            ) : (
              <AddPanel source={d.source} externalId={d.externalId} type={d.type} lists={lists} />
            )
          ) : (
            <p className="text-sm">
              <Link href={`/login?next=${encodeURIComponent(`/media/${source}/${id}`)}`} className="font-medium text-accent hover:underline">Sign in</Link>{" "}
              <span className="text-muted">to track, rate and review this.</span>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            {d.communityRating != null && (
              <p>
                <span className="font-semibold">{d.communityRating.toFixed(1)}</span>
                <span className="text-muted"> / 10 community rating</span>
              </p>
            )}
            {d.country && <p className="text-muted">Country: {d.country}</p>}
          </div>

          {d.genres.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Genres">
              {d.genres.map((g) => (
                <li key={g}>
                  <Link href={`/discover?genre=${encodeURIComponent(g)}&type=${d.type}`} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted hover:border-accent/50 hover:text-foreground">
                    {g}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {d.synopsis && <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed">{d.synopsis}</p>}

          {entry && (d.type === "tv" || d.type === "anime") && (
            <EpisodeChecklist
              entryId={entry.id}
              episodes={episodes.map((e) => ({ id: e.id, season: e.season_number, episode: e.episode_number, title: e.title, airDate: e.air_date, runtime: e.runtime_minutes, watched: watched.has(e.id) }))}
              total={d.episodeCount}
              today={today}
            />
          )}

          {yt && (
            <section>
              <h2 className="mb-2 text-sm font-semibold">Trailer</h2>
              <div className="aspect-video max-w-2xl overflow-hidden rounded-[var(--radius-card)] border border-border bg-black">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${yt}`}
                  title={`${d.title} trailer`}
                  className="size-full"
                  loading="lazy"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </section>
          )}

          {people.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold">{d.type === "book" || d.type === "manga" ? "Authors and staff" : "Cast and crew"}</h2>
              <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {people.map((p, i) => (
                  <li key={`${p.name}-${i}`}>
                    {p.name} <span className="text-muted">{p.role}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {entry && (
            <ReviewSection
              mediaId={d.mediaId!}
              entryId={entry.id}
              reviews={reviews}
              rewatches={history.filter((h) => h.kind === "movie_watch" || h.kind === "completion").map((h) => ({ id: h.id, label: `${h.is_repeat ? "Rewatch" : "First time"} · ${formatDate(h.occurred_on, dateFormat)}` }))}
              dateFormat={dateFormat}
              defaultVisibility={entry.visibility}
            />
          )}

          {entry && history.length > 0 && <HistoryList events={history} type={d.type} dateFormat={dateFormat} />}

          {d.related && d.related.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold">Related</h2>
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {d.related.map((r) => (
                  <li key={`${r.source}:${r.externalId}`}>
                    <Link href={`/media/${r.source}/${encodeURIComponent(r.externalId)}`} className="group block space-y-1">
                      <Poster src={r.posterUrl} alt={r.title} className="transition-transform group-hover:-translate-y-0.5" />
                      <p className="line-clamp-2 text-xs font-medium">{r.title}</p>
                      <p className="text-[11px] text-muted">{r.relation}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <footer className="text-xs text-muted">
            {d.source === "tmdb" && "Data from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB."}
            {d.source === "anilist" && "Data from AniList."}
            {d.source === "openlibrary" && "Data from Open Library."}
            {d.source === "googlebooks" && "Data from Google Books."}
            {d.source === "manual" && "Entered manually."}
          </footer>
        </div>
      </div>
    </article>
  );
}
