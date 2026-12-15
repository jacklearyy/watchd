import {
  MEDIA_TYPE_META,
  PRIORITY_LABELS,
  computeStats,
  formatDate,
  goalProgress,
  goalTitle,
  monthLabel,
  progressPercent,
  progressText,
  progressTotal,
  statusLabel,
  addDays,
  type MediaType,
  type LibraryStatus,
} from "@watchd/core";
import { BookOpen, CalendarClock, Clapperboard, Clock, Film, Home as HomeIcon, Layers, ScrollText, Star, Target, Tv } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TypeStackedChart } from "@/components/charts/charts";
import { IncrementButton } from "@/components/dashboard/increment-button";
import { QuickAdd } from "@/components/dashboard/quick-add";
import { describeEvent } from "@/app/(app)/media/[source]/[id]/history";
import { MediaTile } from "@/components/media/media-tile";
import { Poster } from "@/components/media/poster";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/page-header";
import { ProgressBar } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { getCurrentUser } from "@/lib/auth";
import { mediaHref } from "@/lib/media-key";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { userToday } from "@/lib/today";
import { fmt, formatMinutes, loadUserData } from "@/lib/user-data";

export const metadata: Metadata = { title: "Home" };

function Welcome() {
  return (
    <div className="mx-auto max-w-3xl py-10 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Everything you watch and read, in one place.</h1>
      <p className="mx-auto mt-3 max-w-xl text-muted">
        Track movies, TV, anime, books and manga. Log episodes and chapters, rate and review, keep a diary and see your statistics grow.
      </p>
      <div className="mt-6 flex justify-center gap-2">
        {isSupabaseConfigured ? (
          <>
            <Button asChild><Link href="/signup">Create an account</Link></Button>
            <Button asChild variant="secondary"><Link href="/login">Sign in</Link></Button>
          </>
        ) : (
          <Button asChild variant="secondary"><Link href="/discover">Browse titles</Link></Button>
        )}
      </div>
    </div>
  );
}

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) return <Welcome />;

  const today = await userToday();
  const [profile, data, db] = await Promise.all([getOwnProfile(user.id), loadUserData(user.id), createClient()]);
  const df = profile?.date_format ?? "d MMM yyyy";
  const all = computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range: { from: null, to: null }, today });
  const c = all.consumption;
  const watches = data.events.filter((e) => e.kind === "movie_watch").length;
  const completedOf = (t: MediaType) => data.events.filter((e) => e.kind === "completion" && e.type === t).length;

  const mediaCols = "id, type, title, poster_url, episode_count, chapter_count, page_count, next_release_on, next_release_label, media_external_ids(source, external_id)";
  const [{ data: current }, { data: priority }, { data: releases }, { data: airing }] = await Promise.all([
    db.from("library_entries").select(`id, status, progress, media:media_items!inner(${mediaCols})`).eq("user_id", user.id).in("status", ["in_progress", "repeating"]).order("updated_at", { ascending: false }).limit(8),
    db.from("library_entries").select(`id, priority, queue_position, media:media_items!inner(${mediaCols})`).eq("user_id", user.id).eq("status", "planned").in("priority", ["very_high", "high"]).order("priority").order("queue_position", { nullsFirst: false }).limit(6),
    db.from("library_entries").select(`id, status, media:media_items!inner(${mediaCols})`).eq("user_id", user.id).neq("status", "dropped").gte("media.next_release_on", today).lte("media.next_release_on", addDays(today, 120)).limit(20),
    db.from("library_entries").select("id, media:media_items!inner(id, title, poster_url, media_external_ids(source, external_id), media_episodes!inner(season_number, episode_number, air_date))").eq("user_id", user.id).in("status", ["in_progress", "planned", "on_hold", "repeating"]).gte("media.media_episodes.air_date", today).lte("media.media_episodes.air_date", addDays(today, 60)).limit(20),
  ]);

  type Up = { key: string; date: string; title: string; label: string; href: string; poster: string | null };
  const upcoming: Up[] = [];
  for (const r of (releases ?? []) as any[]) upcoming.push({ key: `r${r.id}`, date: r.media.next_release_on, title: r.media.title, label: r.media.next_release_label ?? "Release", href: mediaHref(r.media.media_external_ids, r.media.id), poster: r.media.poster_url });
  for (const r of (airing ?? []) as any[]) {
    const next = [...r.media.media_episodes].sort((a: any, b: any) => a.air_date.localeCompare(b.air_date))[0];
    if (next && !upcoming.some((u) => u.title === r.media.title))
      upcoming.push({ key: `a${r.id}`, date: next.air_date, title: r.media.title, label: `S${next.season_number} E${next.episode_number}`, href: mediaHref(r.media.media_external_ids, r.media.id), poster: r.media.poster_url });
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));

  const recentlyCompleted = data.events.filter((e) => e.kind === "movie_watch" || e.kind === "completion").slice(0, 6);
  const activity = data.events.slice(0, 8);
  const backlog = c.backlog;
  const goals = data.goals.filter((g) => g.endsOn >= today).slice(0, 4);

  // Last 12 months of completions by type.
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const chart = months.map((m) => {
    const row: Record<string, string | number> = { month: monthLabel(m).replace(/ \d{4}$/, "") };
    for (const e of data.events) if ((e.kind === "movie_watch" || e.kind === "completion") && e.date.startsWith(m)) row[e.type] = Number(row[e.type] ?? 0) + 1;
    return row;
  });

  const empty = data.entries.length === 0;
  const name = profile?.display_name || profile?.username || "there";

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{formatDate(today, df)}</p>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome back, {name}</h1>
        </div>
        <QuickAdd />
      </div>

      {data.hasDemo && (
        <p role="status" className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-sm">
          <DemoBadge /> Sample data is loaded so you can explore. It&apos;s marked “Sample” everywhere and can be removed in <Link href="/settings#data" className="text-accent hover:underline">Settings → Data</Link>.
        </p>
      )}

      {empty ? (
        <EmptyState
          icon={HomeIcon}
          title="Your dashboard fills up as you log"
          description="Add something you're watching or reading, or import your history from Letterboxd, MyAnimeList, AniList or Goodreads. You can also load sample data from Settings to explore."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <QuickAdd label="Add your first title" />
              <Button asChild variant="secondary"><Link href="/import">Import</Link></Button>
            </div>
          }
        />
      ) : (
        <>
          <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatCard label="Media completed" value={fmt(c.uniqueCompleted)} hint={`${fmt(c.totalCompletions)} incl. rewatches`} icon={Layers} href="/stats" />
            <StatCard label="Watch time" value={formatMinutes(c.watchMinutes)} hint={c.estimatedWatchMinutes ? `${formatMinutes(c.estimatedWatchMinutes)} estimated` : "From logged runtimes"} icon={Clock} href="/stats" />
            <StatCard label="Movies watched" value={fmt(watches)} icon={Film} />
            <StatCard label="TV shows completed" value={fmt(completedOf("tv"))} icon={Tv} />
            <StatCard label="Anime completed" value={fmt(completedOf("anime"))} icon={Clapperboard} />
            <StatCard label="Episodes watched" value={fmt(c.episodes)} icon={Tv} />
            <StatCard label="Books read" value={fmt(completedOf("book"))} icon={BookOpen} />
            <StatCard label="Manga completed" value={fmt(completedOf("manga"))} icon={ScrollText} />
            <StatCard label="Chapters read" value={fmt(c.chapters)} icon={ScrollText} />
            <StatCard label="Pages read" value={fmt(c.pages)} icon={BookOpen} />
            <StatCard label="Average rating" value={all.ratings.average != null ? all.ratings.average.toFixed(1) : "—"} hint={`${fmt(all.ratings.count)} rated`} icon={Star} />
            <StatCard label="Reviews written" value={fmt(data.reviews.length)} icon={Star} href="/reviews" />
          </section>

          <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
            <div className="min-w-0 space-y-8">
              <section>
                <SectionHeader title="Currently watching and reading" action={<Link href="/library?status=in_progress" className="text-xs text-accent hover:underline">See all</Link>} />
                {current && current.length > 0 ? (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {(current as any[]).map((r) => {
                      const type = r.media.type as MediaType;
                      const total = progressTotal(type, r.media);
                      const unit = MEDIA_TYPE_META[type].unit;
                      return (
                        <li key={r.id} className="flex gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-3">
                          <Link href={mediaHref(r.media.media_external_ids, r.media.id)} className="w-12 shrink-0"><Poster src={r.media.poster_url} alt={r.media.title} /></Link>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <Link href={mediaHref(r.media.media_external_ids, r.media.id)} className="line-clamp-1 text-sm font-medium hover:underline">{r.media.title}</Link>
                            <p className="text-xs text-muted">{statusLabel(r.status as LibraryStatus, type)} · {progressText(type, r.progress, total) ?? MEDIA_TYPE_META[type].label}</p>
                            {unit && <ProgressBar value={progressPercent(r.progress, total) ?? 0} label={`${r.media.title} progress`} />}
                          </div>
                          {unit && <IncrementButton entryId={r.id} amount={type === "book" ? 10 : 1} label={type === "book" ? "Add 10 pages" : `Log next ${unit}`} disabled={total != null && r.progress >= total} />}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">Nothing in progress. <Link href="/watchlist" className="text-accent hover:underline">Pick something from your watchlist</Link>.</p>
                )}
              </section>

              <section>
                <SectionHeader title="Completed per month" action={<Link href="/stats" className="text-xs text-accent hover:underline">Statistics</Link>} />
                <Card className="p-4"><TypeStackedChart data={chart} x="month" label="Titles completed per month" /></Card>
              </section>

              <section>
                <SectionHeader title="Recently completed" action={<Link href="/diary" className="text-xs text-accent hover:underline">Diary</Link>} />
                {recentlyCompleted.length ? (
                  <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                    {recentlyCompleted.map((e) => (
                      <li key={e.id}><MediaTile href={e.href} title={e.title} posterUrl={e.posterUrl} subtitle={formatDate(e.date, df)} badge={e.isDemo ? <DemoBadge /> : e.isRepeat ? <Badge tone="accent">Rewatch</Badge> : undefined} /></li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">Nothing completed yet.</p>
                )}
              </section>
            </div>

            <aside className="space-y-8">
              <section>
                <SectionHeader title="Goals" action={<Link href="/goals" className="text-xs text-accent hover:underline">{goals.length ? "Manage" : "Set a goal"}</Link>} />
                {goals.length ? (
                  <ul className="space-y-3">
                    {goals.map((g) => {
                      const p = goalProgress(g, { events: data.events, reviewDates: data.reviews, backlogNow: backlog }, today);
                      return (
                        <li key={g.id} className="space-y-1.5 rounded-[var(--radius-card)] border border-border bg-surface p-3">
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-medium">{goalTitle(g)}</span>
                            <span className="tabular-nums text-muted">{p.percent}%</span>
                          </div>
                          <ProgressBar value={p.percent} label={goalTitle(g)} />
                          <p className="text-xs text-muted">{fmt(g.metric === "minutes" ? Math.round(p.current / 60) : p.current)} of {fmt(g.metric === "minutes" ? g.target / 60 : g.target)}{g.metric === "minutes" ? " hours" : ""} · {p.done ? "Done!" : `${p.daysLeft} days left`}</p>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-muted"><Target className="size-4" aria-hidden /> No active goals.</p>
                )}
              </section>

              <section>
                <SectionHeader title="High priority" action={<Link href="/watchlist" className="text-xs text-accent hover:underline">Watchlist</Link>} />
                {priority && priority.length ? (
                  <ul className="space-y-2">
                    {(priority as any[]).map((r) => (
                      <li key={r.id}>
                        <Link href={mediaHref(r.media.media_external_ids, r.media.id)} className="flex items-center gap-3 rounded-lg p-1 hover:bg-surface-raised">
                          <div className="w-9 shrink-0"><Poster src={r.media.poster_url} alt={r.media.title} /></div>
                          <div className="min-w-0">
                            <p className="truncate text-sm">{r.media.title}</p>
                            <p className="text-xs text-muted">{PRIORITY_LABELS[r.priority as keyof typeof PRIORITY_LABELS]} · {MEDIA_TYPE_META[r.media.type as MediaType].label}</p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">No high-priority items.</p>
                )}
              </section>

              <section>
                <SectionHeader title="Upcoming releases" />
                {upcoming.length ? (
                  <ul className="space-y-2 text-sm">
                    {upcoming.slice(0, 8).map((u) => (
                      <li key={u.key} className="flex items-center gap-3">
                        <CalendarClock className="size-4 shrink-0 text-muted" aria-hidden />
                        <Link href={u.href} className="min-w-0 flex-1 truncate hover:underline">{u.title}</Link>
                        <span className="shrink-0 text-xs text-muted">{u.label} · {formatDate(u.date, df)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">No upcoming releases for titles you track.</p>
                )}
              </section>

              <section>
                <SectionHeader title="Recent activity" />
                {activity.length ? (
                  <ul className="space-y-2 text-sm">
                    {activity.map((e) => (
                      <li key={e.id} className="flex gap-2">
                        <span className="w-16 shrink-0 text-xs tabular-nums text-muted">{formatDate(e.date, df).replace(/ \d{4}$/, "")}</span>
                        <span className="min-w-0">
                          <span className="text-muted">{describeEvent(e.kind, e.type, e.quantity, e.episode)}</span>{" "}
                          <Link href={e.href} className="hover:underline">{e.title}</Link>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">No activity yet.</p>
                )}
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
