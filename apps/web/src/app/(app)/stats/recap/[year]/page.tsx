import { MEDIA_TYPES, MEDIA_TYPE_META, WEEKDAYS, computeStats, formatDate, monthLabel } from "@watchd/core";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Poster } from "@/components/media/poster";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { userToday } from "@/lib/today";
import { fmt, loadUserData } from "@/lib/user-data";

export async function generateMetadata({ params }: PageProps<"/stats/recap/[year]">): Promise<Metadata> {
  const { year } = await params;
  return { title: `${year} in review` };
}

function Big({ value, label }: { value: string; label: string }) {
  return (
    <div className="animate-rise">
      <p className="text-5xl font-semibold tabular-nums tracking-tight text-accent sm:text-6xl">{value}</p>
      <p className="mt-1 text-sm text-muted">{label}</p>
    </div>
  );
}

/** Annual recap, generated from the year's logged events. */
export default async function RecapPage({ params }: PageProps<"/stats/recap/[year]">) {
  const { year } = await params;
  if (!/^\d{4}$/.test(year)) notFound();
  const user = await requireUser(`/stats/recap/${year}`);
  const [profile, data, today] = await Promise.all([getOwnProfile(user.id), loadUserData(user.id), userToday()]);
  const df = profile?.date_format ?? "d MMM yyyy";
  const s = computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range: { from: `${year}-01-01`, to: `${year}-12-31` }, today });
  const c = s.consumption;
  const yearEvents = data.events.filter((e) => e.date.startsWith(year) && (e.kind === "movie_watch" || e.kind === "completion")).sort((a, b) => a.date.localeCompare(b.date));
  const first = yearEvents[0];
  const last = yearEvents.at(-1);
  const top = s.ratings.highest[0];
  const prev = String(Number(year) - 1);
  const next = String(Number(year) + 1);

  return (
    <div className="mx-auto max-w-4xl space-y-14 pb-10">
      <nav className="flex items-center justify-between text-sm">
        <Link href={`/stats/recap/${prev}`} className="flex items-center gap-1 text-muted hover:text-foreground"><ChevronLeft className="size-4" aria-hidden /> {prev}</Link>
        <Link href="/stats" className="text-muted hover:text-foreground">All statistics</Link>
        {Number(next) <= Number(today.slice(0, 4)) ? <Link href={`/stats/recap/${next}`} className="flex items-center gap-1 text-muted hover:text-foreground">{next} <ChevronRight className="size-4" aria-hidden /></Link> : <span />}
      </nav>

      <header className="text-center">
        <p className="flex items-center justify-center gap-2 text-sm font-medium uppercase tracking-widest text-accent"><Sparkles className="size-4" aria-hidden /> Your year in review</p>
        <h1 className="mt-2 text-6xl font-semibold tracking-tight sm:text-7xl">{year}</h1>
        {year === today.slice(0, 4) && <p className="mt-2 text-sm text-muted">So far, up to {formatDate(today, df)}</p>}
      </header>

      {c.totalCompletions === 0 && c.episodes === 0 && c.chapters === 0 && c.pages === 0 ? (
        <EmptyState icon={Sparkles} title={`Nothing logged in ${year}`} description="Your recap is built from your diary. Log what you watch and read and it fills in." />
      ) : (
        <>
          <section className="grid gap-10 text-center sm:grid-cols-3">
            <Big value={fmt(c.uniqueCompleted)} label="titles completed" />
            <Big value={fmt(Math.round(c.watchMinutes / 60))} label="hours watched" />
            <Big value={fmt(c.episodes)} label="episodes" />
            <Big value={fmt(c.chapters)} label="chapters read" />
            <Big value={fmt(c.pages)} label="pages read" />
            <Big value={fmt(s.reviewsWritten)} label="reviews written" />
          </section>

          <section className="rounded-[var(--radius-card)] border border-border bg-surface p-6">
            <h2 className="mb-4 text-lg font-semibold">By the numbers</h2>
            <ul className="grid gap-3 sm:grid-cols-5">
              {MEDIA_TYPES.map((t) => (
                <li key={t} className="rounded-lg bg-surface-raised p-3 text-center">
                  <p className="text-2xl font-semibold tabular-nums">{c.byType[t]}</p>
                  <p className="text-xs text-muted">{MEDIA_TYPE_META[t].plural}</p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted">
              {c.rewatches > 0 && <>You revisited {c.rewatches} {c.rewatches === 1 ? "favourite" : "favourites"}. </>}
              {s.habits.mostActiveMonth && <>{monthLabel(s.habits.mostActiveMonth.month, true).split(" ")[0]} was your busiest month. </>}
              {s.habits.mostActiveWeekday != null && <>{WEEKDAYS[s.habits.mostActiveWeekday]}s were your favourite day. </>}
              {s.habits.longestStreak > 1 && <>Your longest streak was {s.habits.longestStreak} days.</>}
            </p>
          </section>

          {top && (
            <section className="grid items-center gap-6 sm:grid-cols-[180px_1fr]">
              <Link href={top.href} className="mx-auto w-40 sm:w-full"><Poster src={top.posterUrl} alt={top.title} className="shadow-2xl" /></Link>
              <div>
                <p className="text-sm uppercase tracking-widest text-accent">Highest rated</p>
                <h2 className="mt-1 text-3xl font-semibold">{top.title}</h2>
                <p className="mt-1 text-muted">You gave it {top.rating}/10.</p>
              </div>
            </section>
          )}

          {s.preferences.genres.length > 0 && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">Your genres</h2>
              <ol className="space-y-2">
                {s.preferences.genres.slice(0, 5).map((g, i) => (
                  <li key={g.name} className="flex items-baseline gap-4">
                    <span className="w-8 text-2xl font-semibold tabular-nums text-muted">{i + 1}</span>
                    <span className="text-2xl font-medium">{g.name}</span>
                    <span className="text-sm text-muted">{g.count} titles</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {(first || last) && (
            <section className="grid gap-4 sm:grid-cols-2">
              {first && <div className="rounded-[var(--radius-card)] border border-border bg-surface p-4"><p className="text-xs text-muted">First finish of the year</p><Link href={first.href} className="mt-1 block font-medium hover:underline">{first.title}</Link><p className="text-xs text-muted">{formatDate(first.date, df)}</p></div>}
              {last && <div className="rounded-[var(--radius-card)] border border-border bg-surface p-4"><p className="text-xs text-muted">Most recent finish</p><Link href={last.href} className="mt-1 block font-medium hover:underline">{last.title}</Link><p className="text-xs text-muted">{formatDate(last.date, df)}</p></div>}
            </section>
          )}

          {s.completedMedia.length > 0 && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">Everything you finished</h2>
              <ul className="grid grid-cols-5 gap-2 sm:grid-cols-8">
                {s.completedMedia.map((e) => <li key={e.id}><Link href={e.href} title={e.title}><Poster src={e.posterUrl} alt={e.title} /></Link></li>)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
