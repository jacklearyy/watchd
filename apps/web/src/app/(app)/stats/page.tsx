import { MEDIA_TYPES, MEDIA_TYPE_META, WEEKDAYS, computeStats, formatDate, formatDuration, monthLabel, periodRange, type PeriodKey, type Ranked } from "@watchd/core";
import { BarChart3, CalendarDays, Clock, Flame, Repeat, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SimpleBarChart, SimpleLineChart, TypeStackedChart } from "@/components/charts/charts";
import { MediaTile } from "@/components/media/media-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader, SectionHeader } from "@/components/ui/page-header";
import { ProgressBar } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { Segmented } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { userToday } from "@/lib/today";
import { fmt, formatMinutes, loadUserData } from "@/lib/user-data";

export const metadata: Metadata = { title: "Statistics" };

function RankList({ title, items, empty }: { title: string; items: Ranked[]; empty: string }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ol className="space-y-2">
          {items.slice(0, 8).map((i) => (
            <li key={i.name} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate">{i.name}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted">{i.count}{i.avgRating != null ? ` · ★ ${i.avgRating}` : ""}</span>
              </div>
              <ProgressBar value={(i.count / max) * 100} label={`${i.name}: ${i.count}`} className="h-1" />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  if (!isSupabaseConfigured) return <EmptyState icon={BarChart3} title="Connect Supabase to see statistics" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  const user = await requireUser("/stats");
  const [profile, data, today] = await Promise.all([getOwnProfile(user.id), loadUserData(user.id), userToday()]);
  const df = profile?.date_format ?? "d MMM yyyy";
  const sp = await searchParams;
  const years = [...new Set(data.events.map((e) => e.date.slice(0, 4)))].sort().reverse();
  const thisYear = today.slice(0, 4);
  const pastYears = years.filter((y) => y !== thisYear);
  const raw = typeof sp.period === "string" ? sp.period : "all";
  const period = (["week", "month", "year", "all", "custom"].includes(raw) || /^year-\d{4}$/.test(raw) ? raw : "all") as PeriodKey;
  const custom = { from: typeof sp.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : null, to: typeof sp.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : null };
  const range = periodRange(period, today, custom, (profile?.week_starts_on ?? 1) as 0 | 1);
  const s = computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range, today });
  const c = s.consumption;
  const dur = formatDuration(c.watchMinutes);

  if (data.events.length === 0 && data.entries.length === 0) {
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeader title="Statistics" />
        <EmptyState icon={BarChart3} title="No statistics yet" description="Statistics are calculated from what you log. Track a few titles and they'll appear here." action={<Button asChild><Link href="/discover">Find something</Link></Button>} />
      </div>
    );
  }

  const monthly = c.monthly.map((m) => {
    const row: Record<string, string | number> = { month: monthLabel(m.month) };
    for (const t of MEDIA_TYPES) row[t] = 0;
    for (const e of data.events) if ((e.kind === "movie_watch" || e.kind === "completion") && e.date.startsWith(m.month) && (range.from == null || e.date >= range.from) && (range.to == null || e.date <= range.to)) row[e.type] = Number(row[e.type]) + 1;
    return row;
  });
  const periodLabel = period === "all" ? "All time" : period === "custom" ? `${custom.from ?? "start"} to ${custom.to ?? "today"}` : period === "week" ? "This week" : period === "month" ? "This month" : period === "year" ? `This year (${thisYear})` : period.slice(5);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title="Statistics"
        description={`${periodLabel} · calculated from ${fmt(data.events.length)} logged entries`}
        actions={<Button asChild variant="secondary"><Link href={`/stats/recap/${period.startsWith("year-") ? period.slice(5) : thisYear}`}><Sparkles aria-hidden /> Year in review</Link></Button>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Period"
          current={period}
          options={[
            { key: "week", label: "This week", href: "/stats?period=week" },
            { key: "month", label: "This month", href: "/stats?period=month" },
            { key: "year", label: "This year", href: "/stats?period=year" },
            ...pastYears.slice(0, 4).map((y) => ({ key: `year-${y}`, label: y, href: `/stats?period=year-${y}` })),
            { key: "all", label: "All time", href: "/stats?period=all" },
          ]}
        />
        <form action="/stats" className="flex items-center gap-1.5 text-xs text-muted">
          <input type="hidden" name="period" value="custom" />
          <Input type="date" name="from" aria-label="From" defaultValue={custom.from ?? ""} className="h-8 w-auto text-xs" />
          <span>to</span>
          <Input type="date" name="to" aria-label="To" defaultValue={custom.to ?? ""} className="h-8 w-auto text-xs" />
          <Button size="sm" variant="secondary" type="submit">Custom range</Button>
        </form>
      </div>

      <section className="space-y-3">
        <SectionHeader title="Consumption" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Unique titles completed" value={fmt(c.uniqueCompleted)} />
          <StatCard label="Completions incl. rewatches" value={fmt(c.totalCompletions)} hint={`${fmt(c.rewatches)} rewatches / rereads`} />
          <StatCard label="Episodes watched" value={fmt(c.episodes)} />
          <StatCard label="Chapters read" value={fmt(c.chapters)} />
          <StatCard label="Pages read" value={fmt(c.pages)} />
          <StatCard label="Backlog" value={fmt(c.backlog)} hint="Plan to watch / read" href="/watchlist" />
          {MEDIA_TYPES.map((t) => <StatCard key={t} label={`${MEDIA_TYPE_META[t].plural} completed`} value={fmt(c.byType[t])} />)}
          <StatCard label="Completion rate" value={c.completionRate != null ? `${c.completionRate}%` : "—"} hint="Of titles you've started" />
          <StatCard label="Drop rate" value={c.dropRate != null ? `${c.dropRate}%` : "—"} />
          <StatCard label="Reviews written" value={fmt(s.reviewsWritten)} />
          <StatCard label="Reading time" value={c.readingMinutes ? formatMinutes(c.readingMinutes) : "—"} hint="From sessions where you logged minutes" />
        </div>
        {monthly.length > 0 && <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">Monthly completions</h3><TypeStackedChart data={monthly} x="month" label="Completions per month by media type" /></Card>}
        {c.yearly.length > 1 && <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">Yearly completions</h3><SimpleBarChart data={c.yearly.map((y) => ({ year: y.year, completions: y.completions }))} x="year" y="completions" label="Completions" /></Card>}
      </section>

      <section className="space-y-3">
        <SectionHeader title="Time spent watching" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Total" value={`${dur.days} d ${dur.hours} h`} hint={`${fmt(Math.round(c.watchMinutes / 60))} hours · ${fmt(c.watchMinutes)} min`} icon={Clock} />
          <StatCard label="Movies" value={formatMinutes(c.watchMinutesByType.movie)} />
          <StatCard label="TV shows" value={formatMinutes(c.watchMinutesByType.tv)} />
          <StatCard label="Anime" value={formatMinutes(c.watchMinutesByType.anime)} />
          <StatCard label="Average per day" value={formatMinutes(c.averageDailyWatchMinutes)} />
          <StatCard label="Estimated portion" value={formatMinutes(c.estimatedWatchMinutes)} hint={c.unknownRuntimeEvents ? `${c.unknownRuntimeEvents} entries have no runtime` : "Confirmed or manual otherwise"} />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {c.weekly.length > 0 && <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">Weekly watch time</h3><SimpleBarChart data={c.weekly.slice(-26).map((w) => ({ week: formatDate(w.week, df).replace(/ \d{4}$/, ""), hours: Math.round(w.watchMinutes / 6) / 10 }))} x="week" y="hours" label="Hours" unit="h" /></Card>}
          {c.monthly.length > 0 && <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">Monthly watch time</h3><SimpleBarChart data={c.monthly.map((m) => ({ month: monthLabel(m.month), hours: Math.round(m.watchMinutes / 6) / 10 }))} x="month" y="hours" label="Hours" unit="h" /></Card>}
        </div>
        {c.yearly.length > 1 && <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">Yearly watch time</h3><SimpleBarChart data={c.yearly.map((y) => ({ year: y.year, hours: Math.round(y.watchMinutes / 60) }))} x="year" y="hours" label="Hours" unit="h" /></Card>}
      </section>

      <section className="space-y-3">
        <SectionHeader title="Ratings" />
        <div className="grid gap-3 lg:grid-cols-[260px_1fr]">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <StatCard label="Average rating" value={s.ratings.average != null ? s.ratings.average.toFixed(1) : "—"} hint={`${fmt(s.ratings.count)} rated titles`} />
            <Card className="p-4">
              <h3 className="mb-2 text-xs font-medium text-muted">Average by type</h3>
              <ul className="space-y-1 text-sm">
                {s.ratings.averageByType.map((t) => (
                  <li key={t.type} className="flex justify-between"><span>{MEDIA_TYPE_META[t.type].plural}</span><span className="tabular-nums text-muted">{t.average ?? "—"}{t.count ? ` (${t.count})` : ""}</span></li>
                ))}
              </ul>
            </Card>
          </div>
          <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">Rating distribution</h3><SimpleBarChart data={s.ratings.distribution.map((d) => ({ rating: String(d.rating), titles: d.count }))} x="rating" y="titles" label="Titles" /></Card>
        </div>
        {s.ratings.trend.length > 1 && <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">Average rating over time</h3><SimpleLineChart data={s.ratings.trend.map((t) => ({ month: monthLabel(t.month), average: t.average }))} x="month" y="average" label="Average rating" domain={[1, 10]} /></Card>}
        <div className="grid gap-3 md:grid-cols-2">
          {[{ title: "Highest rated", list: s.ratings.highest }, { title: "Lowest rated", list: s.ratings.lowest }].map((g) => (
            <Card key={g.title} className="p-4">
              <h3 className="mb-3 text-sm font-semibold">{g.title}</h3>
              {g.list.length ? <ul className="grid grid-cols-5 gap-2">{g.list.map((e) => <li key={e.id}><MediaTile href={e.href} title={e.title} posterUrl={e.posterUrl} subtitle={`★ ${e.rating}`} /></li>)}</ul> : <p className="text-sm text-muted">Rate some titles to see this.</p>}
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <SectionHeader title="Personal preferences" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <RankList title="Most watched genres" items={s.preferences.genres} empty="No genres yet." />
          <RankList title="Highest-rated genres" items={s.preferences.topRatedGenres} empty="Rate completed titles to see this." />
          <RankList title="Most watched directors" items={s.preferences.directors} empty="Director credits come from TMDB." />
          <RankList title="Most watched actors" items={s.preferences.actors} empty="Cast credits come from TMDB." />
          <RankList title="Most read authors" items={s.preferences.authors} empty="Complete a book or manga." />
          <RankList title="Most watched anime studios" items={s.preferences.studios} empty="Complete an anime." />
          <RankList title="Release decades" items={s.preferences.decades} empty="No release dates yet." />
          <RankList title="Countries of origin" items={s.preferences.countries} empty="Country data comes from TMDB and AniList." />
        </div>
      </section>

      <section className="space-y-3">
        <SectionHeader title="Habits" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Current streak" value={`${s.habits.currentStreak} days`} icon={Flame} />
          <StatCard label="Longest streak" value={`${s.habits.longestStreak} days`} hint={s.habits.longestStreakEnd ? `Ended ${formatDate(s.habits.longestStreakEnd, df)}` : undefined} icon={Flame} />
          <StatCard label="Most active month" value={s.habits.mostActiveMonth ? monthLabel(s.habits.mostActiveMonth.month) : "—"} hint={s.habits.mostActiveMonth ? `${s.habits.mostActiveMonth.events} entries` : undefined} icon={CalendarDays} />
          <StatCard label="Most active day" value={s.habits.mostActiveWeekday != null ? WEEKDAYS[s.habits.mostActiveWeekday]! : "—"} />
          <StatCard label="Avg. time to finish a series" value={s.habits.averageDaysToCompleteSeries != null ? `${s.habits.averageDaysToCompleteSeries} days` : "—"} />
          <StatCard label="Avg. time to finish a book" value={s.habits.averageDaysToFinishBook != null ? `${s.habits.averageDaysToFinishBook} days` : "—"} />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Card className="p-4"><h3 className="mb-2 text-sm font-semibold">Activity by day of the week</h3><SimpleBarChart data={s.habits.weekdays.map((w) => ({ day: WEEKDAYS[w.day]!.slice(0, 3), entries: w.events }))} x="day" y="entries" label="Entries" /></Card>
          <Card className="p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Repeat className="size-4" aria-hidden /> Most rewatched and reread</h3>
            {s.habits.mostRewatched.length ? <ul className="grid grid-cols-5 gap-2">{s.habits.mostRewatched.map((e) => <li key={e.id}><MediaTile href={e.href} title={e.title} posterUrl={e.posterUrl} subtitle={`${e.times}×`} /></li>)}</ul> : <p className="text-sm text-muted">Nothing rewatched in this period.</p>}
          </Card>
        </div>
      </section>

      {s.completedMedia.length > 0 && (
        <section>
          <SectionHeader title={`Completed in this period (${s.completedMedia.length})`} />
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-10">
            {s.completedMedia.slice(0, 60).map((e) => <li key={e.id}><MediaTile href={e.href} title={e.title} posterUrl={e.posterUrl} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
