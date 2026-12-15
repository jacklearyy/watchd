import { formatDate, greeting, type DashboardSection, type DateFormat } from "@watchd/core";
import { Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { QuickAdd } from "@/components/dashboard/quick-add";
import { CustomiseDashboard } from "@/components/home/customise-dashboard";
import { LoadSampleButton } from "@/components/home/load-sample";
import { GlobalSearch } from "@/components/shell/global-search";
import { DemoBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadDashboard, type Dashboard } from "@/lib/dashboard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { userTimeZone, userToday } from "@/lib/today";
import {
  ActivitySection,
  ContinueSection,
  GoalsSection,
  HeroSection,
  HeroSkeleton,
  RailSectionSkeleton,
  RecentSection,
  RecentlyAddedSection,
  RecommendedSection,
  StatsStrip,
  TrendingSection,
  UpNextSection,
  UpcomingSection,
} from "./home-sections";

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

function renderSection(key: DashboardSection, d: Dashboard, today: string) {
  switch (key) {
    case "stats":
      return <StatsStrip d={d} />;
    case "continue":
      return <ContinueSection d={d} />;
    case "recent":
      return <RecentSection d={d} />;
    case "upNext":
      return <UpNextSection d={d} />;
    case "recommended":
      return <Suspense fallback={<RailSectionSkeleton title="Recommended for you" />}><RecommendedSection d={d} /></Suspense>;
    case "upcoming":
      return <Suspense fallback={<RailSectionSkeleton title="Upcoming releases" />}><UpcomingSection d={d} today={today} /></Suspense>;
    case "trending":
      return <Suspense fallback={<RailSectionSkeleton title="Trending and popular" />}><TrendingSection d={d} /></Suspense>;
    case "activity":
      return <ActivitySection d={d} />;
    case "goals":
      return <GoalsSection d={d} today={today} />;
    case "recentlyAdded":
      return <RecentlyAddedSection d={d} />;
  }
}

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) return <Welcome />;

  const [today, tz] = await Promise.all([userToday(), userTimeZone()]);
  const d = await loadDashboard(user.id, today);
  const hour = Number(new Intl.DateTimeFormat("en-AU", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date()));
  const empty = d.data.entries.length === 0;
  const compact = d.prefs.density === "compact";
  const style = { "--card-w": compact ? "7.5rem" : "9.5rem" } as CSSProperties;

  return (
    <div style={style} className={compact ? "mx-auto max-w-7xl space-y-8 sm:[--card-w:8.5rem]" : "mx-auto max-w-7xl space-y-12 sm:[--card-w:10.5rem]"}>
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted">{formatDate(today, d.dateFormat as DateFormat)}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
            {greeting(hour)}, {d.name}.
          </h1>
          {d.summary && <p className="mt-1.5 text-sm text-muted">{d.summary}</p>}
        </div>
        <div className="flex items-center gap-2 lg:w-[30rem]">
          <div className="min-w-0 flex-1">
            <GlobalSearch large />
          </div>
          <QuickAdd />
          <CustomiseDashboard prefs={d.prefs} />
        </div>
      </header>

      {d.data.hasDemo && (
        <p role="status" className="rounded-xl bg-surface px-4 py-3 text-sm text-muted">
          <DemoBadge /> Sample data is loaded so you can explore. Remove it any time in{" "}
          <Link href="/settings#data" className="text-accent hover:underline">Settings, Data</Link>.
        </p>
      )}

      {empty ? (
        <>
          <section aria-labelledby="start" className="rounded-2xl bg-surface p-6 sm:p-8">
            <h2 id="start" className="text-xl font-medium tracking-tight">Start your library</h2>
            <p className="mt-2 max-w-xl text-sm text-muted">
              Add something you&apos;re watching or reading, or bring your history over from Letterboxd, MyAnimeList, AniList or Goodreads. Your home page fills in as you log: progress, recommendations, releases and stats.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <QuickAdd label="Add your first title" />
              <Button asChild variant="secondary"><Link href="/import"><Upload aria-hidden /> Import history</Link></Button>
              <LoadSampleButton />
            </div>
          </section>
          <Suspense fallback={<RailSectionSkeleton title="Trending and popular" />}>
            <TrendingSection d={d} />
          </Suspense>
        </>
      ) : (
        <>
          <Suspense fallback={<HeroSkeleton />}>
            <HeroSection d={d} today={today} />
          </Suspense>
          {d.prefs.order.filter((k) => !d.prefs.hidden.includes(k)).map((k) => (
            <div key={k} className="min-w-0">{renderSection(k, d, today)}</div>
          ))}
        </>
      )}
    </div>
  );
}
