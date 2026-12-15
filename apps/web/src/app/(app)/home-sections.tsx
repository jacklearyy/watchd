import "server-only";
import { MEDIA_TYPE_META, formatDate, goalProgress, goalTitle, progressText, type DateFormat, type MediaType } from "@watchd/core";
import { getDiscoverSection, type MediaDetails, type MediaSummary } from "@watchd/metadata";
import { Flame, Plus } from "lucide-react";
import Link from "next/link";
import { cache, type ReactNode } from "react";
import { GoalForm } from "@/app/(app)/goals/goal-form";
import { SimpleBarChart } from "@/components/charts/charts";
import { IncrementAction, PrioritySelect, RemoveAction, StartAction } from "@/components/home/card-actions";
import { RailSkeleton, SummaryRail, TrendingRail } from "@/components/home/discover-rail";
import { HeroCarousel, type HeroSlide } from "@/components/home/hero-carousel";
import { MediaCard, TypeLabel } from "@/components/home/media-card";
import { PickForMe } from "@/components/home/pick-for-me";
import { Rail, RailItem } from "@/components/home/rail";
import { RecentRail } from "@/components/home/recent-rail";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { Dashboard } from "@/lib/dashboard";
import { metadataConfig } from "@/lib/metadata";
import { detailsFor, loadRecommendations, summaryHref, within } from "@/lib/recommendations";
import { createClient } from "@/lib/supabase/server";
import { fmt, formatMinutes } from "@/lib/user-data";

// Shared between the hero and the rails within one request.
const getRecommendations = cache((d: Dashboard) => loadRecommendations(d).catch(() => []));
const getSection = cache((section: "trending" | "upcoming") => within(getDiscoverSection(section, metadataConfig(60 * 60 * 3)), 4000, [] as MediaSummary[]));

const isRead = (t: MediaType) => t === "book" || t === "manga";
const shortDate = (date: string, df: string) => formatDate(date, df as DateFormat).replace(/,? \d{4}$/, "");
const daysUntil = (today: string, date: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
const countdown = (n: number) => (n <= 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`);
const wants = (d: Dashboard) => (t: MediaType) => !d.prefs.types.length || d.prefs.types.includes(t);

export function Section({ id, title, sub, action, children }: { id: string; title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-medium tracking-tight">{title}</h2>
          {sub && <p className="text-sm text-muted">{sub}</p>}
        </div>
        {action && <div className="flex shrink-0 items-center gap-3">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export const ViewAll = ({ href, children = "View all" }: { href: string; children?: ReactNode }) => (
  <Link href={href} className="rounded-sm text-sm text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{children}</Link>
);

const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-xl bg-surface px-4 py-6 text-sm text-muted">{children}</p>;

/* ---------- Hero ---------- */

export function HeroSkeleton() {
  return <Skeleton className="h-[clamp(380px,56vh,540px)] w-full rounded-2xl" />;
}

const detailMeta = (m: MediaDetails) =>
  [m.genres[0], m.year ? String(m.year) : null, m.type === "movie" && m.runtimeMinutes ? formatMinutes(m.runtimeMinutes) : m.episodeCount ? `${m.episodeCount} episodes` : m.chapterCount ? `${m.chapterCount} chapters` : m.pageCount ? `${m.pageCount} pages` : null].filter(Boolean) as string[];

export async function HeroSection({ d, today }: { d: Dashboard; today: string }) {
  const ok = wants(d);
  const db = await createClient();
  const recent = d.recent.find((r) => ok(r.type));
  const upcoming = d.upcoming.find((u) => ok(u.type));
  const ids = [recent?.mediaId, upcoming?.mediaId].filter((x): x is string => !!x);
  const [media, recs, trending] = await Promise.all([
    ids.length ? db.from("media_items").select("id, backdrop_url, synopsis, genres, release_year").in("id", ids).then((r) => (r.data ?? []) as any[]) : Promise.resolve([] as any[]),
    getRecommendations(d),
    getSection("trending"),
  ]);
  const recPick = recs[0]?.items[0] ?? null;
  const trendPick = trending.find((m) => ok(m.type) && !d.inLibrary.has(summaryHref(m)) && summaryHref(m) !== (recPick && summaryHref(recPick))) ?? null;
  const [recDetails, trendDetails] = await Promise.all([recPick, trendPick].map((m) => (m ? detailsFor([m], 1).then((x) => x[0] ?? null) : Promise.resolve(null))));
  const mediaById = new Map(media.map((m) => [m.id, m]));

  const slides: HeroSlide[] = [];
  const c = d.continueItems.find((i) => ok(i.type));
  if (c) {
    const unit = MEDIA_TYPE_META[c.type].unit;
    slides.push({
      key: `c-${c.entryId}`,
      reason: isRead(c.type) ? "Continue reading" : "Continue watching",
      type: c.type,
      title: c.title,
      href: c.href,
      synopsis: c.synopsis,
      meta: [c.genres[0], c.year ? String(c.year) : null, progressText(c.type, c.progress, c.total)].filter(Boolean) as string[],
      rating: c.rating,
      backdropUrl: c.backdropUrl,
      posterUrl: c.posterUrl,
      actions: [
        ...(unit && !(c.total != null && c.progress >= c.total) ? [{ kind: "increment" as const, label: c.type === "book" ? "Log 10 pages" : `Log next ${unit}`, entryId: c.entryId, amount: c.type === "book" ? 10 : 1 }] : []),
        { kind: "link", label: "View details", href: c.href },
      ],
    });
  }
  const w = d.watchlist.find((i) => ok(i.type) && (i.priority === "very_high" || i.priority === "high")) ?? d.watchlist.find((i) => ok(i.type));
  if (w)
    slides.push({
      key: `w-${w.entryId}`,
      reason: w.priority === "very_high" || w.priority === "high" ? "High priority on your watchlist" : "Next on your watchlist",
      type: w.type,
      title: w.title,
      href: w.href,
      synopsis: w.synopsis,
      meta: [w.genres[0], w.year ? String(w.year) : null, w.runtimeLabel].filter(Boolean) as string[],
      rating: null,
      backdropUrl: w.backdropUrl,
      posterUrl: w.posterUrl,
      actions: [{ kind: "start", label: isRead(w.type) ? "Start reading" : "Start watching", entryId: w.entryId }, { kind: "link", label: "View details", href: w.href }],
    });
  if (recDetails && recs[0])
    slides.push({
      key: `rec-${summaryHref(recDetails)}`,
      reason: recs[0].title,
      type: recDetails.type,
      title: recDetails.title,
      href: summaryHref(recDetails),
      synopsis: recDetails.synopsis,
      meta: detailMeta(recDetails),
      rating: null,
      backdropUrl: recDetails.backdropUrl,
      posterUrl: recDetails.posterUrl,
      actions: [{ kind: "add", label: "Add to watchlist", source: recDetails.source, externalId: recDetails.externalId }, { kind: "link", label: "View details", href: summaryHref(recDetails) }],
    });
  if (recent) {
    const m = mediaById.get(recent.mediaId);
    slides.push({
      key: `r-${recent.key}`,
      reason: `${isRead(recent.type) ? "Finished" : "Watched"} ${shortDate(recent.date, d.dateFormat)}`,
      type: recent.type,
      title: recent.title,
      href: recent.href,
      synopsis: m?.synopsis ?? null,
      meta: [m?.genres?.[0], m?.release_year ? String(m.release_year) : null].filter(Boolean) as string[],
      rating: recent.rating,
      backdropUrl: m?.backdrop_url ?? null,
      posterUrl: recent.posterUrl,
      actions: [{ kind: "link", label: recent.reviewed ? "View details" : "Rate or review", href: recent.href }],
    });
  }
  if (upcoming) {
    const m = mediaById.get(upcoming.mediaId);
    slides.push({
      key: `u-${upcoming.key}`,
      reason: `${upcoming.label}, ${countdown(daysUntil(today, upcoming.date)).toLowerCase()}`,
      type: upcoming.type,
      title: upcoming.title,
      href: upcoming.href,
      synopsis: m?.synopsis ?? null,
      meta: [m?.genres?.[0], formatDate(upcoming.date, d.dateFormat as DateFormat)].filter(Boolean) as string[],
      rating: null,
      backdropUrl: m?.backdrop_url ?? null,
      posterUrl: upcoming.posterUrl,
      actions: [{ kind: "link", label: "View details", href: upcoming.href }],
    });
  }
  if (trendDetails)
    slides.push({
      key: `t-${summaryHref(trendDetails)}`,
      reason: "Trending this week",
      type: trendDetails.type,
      title: trendDetails.title,
      href: summaryHref(trendDetails),
      synopsis: trendDetails.synopsis,
      meta: detailMeta(trendDetails),
      rating: null,
      backdropUrl: trendDetails.backdropUrl,
      posterUrl: trendDetails.posterUrl,
      actions: [{ kind: "add", label: "Add to watchlist", source: trendDetails.source, externalId: trendDetails.externalId }, { kind: "link", label: "View details", href: summaryHref(trendDetails) }],
    });

  return <HeroCarousel slides={slides} autoRotate={d.prefs.autoRotate} />;
}

/* ---------- Sections ---------- */

export function StatsStrip({ d }: { d: Dashboard }) {
  return (
    <nav aria-label="Your totals" className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
      <ul className="flex min-w-max gap-2">
        {d.stats.map((s) => (
          <li key={s.label}>
            <Link href={s.href} className="flex flex-col rounded-xl bg-surface px-4 py-3 transition-colors hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="text-xl font-medium tabular-nums tracking-tight">{s.value}</span>
              <span className="text-xs text-muted">{s.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ContinueSection({ d }: { d: Dashboard }) {
  const items = d.continueItems.filter((i) => wants(d)(i.type));
  return (
    <Section id="continue" title="Continue watching and reading" action={<ViewAll href="/library?status=in_progress" />}>
      {items.length ? (
        <Rail label="Continue watching and reading">
          {items.map((i) => {
            const unit = MEDIA_TYPE_META[i.type].unit;
            const done = i.total != null && i.progress >= i.total;
            return (
              <RailItem key={i.entryId}>
                <MediaCard
                  href={i.href}
                  title={i.title}
                  posterUrl={i.posterUrl}
                  progress={i.percent}
                  actions={unit && !done ? <IncrementAction entryId={i.entryId} amount={i.type === "book" ? 10 : 1} label={i.type === "book" ? `Log 10 pages of ${i.title}` : `Log next ${unit} of ${i.title}`} /> : undefined}
                  meta={
                    <>
                      <p className="tabular-nums">
                        {progressText(i.type, i.progress, i.total) ?? MEDIA_TYPE_META[i.type].label}
                        {i.percent != null && <span className="text-foreground"> {Math.round(i.percent)}%</span>}
                      </p>
                      {i.lastActivity && <p className="tabular-nums">Last {shortDate(i.lastActivity, d.dateFormat)}</p>}
                    </>
                  }
                />
              </RailItem>
            );
          })}
        </Rail>
      ) : (
        <Empty>Nothing in progress. Start something from <Link href="/watchlist" className="text-accent hover:underline">your watchlist</Link> and it will show here.</Empty>
      )}
    </Section>
  );
}

export function RecentSection({ d }: { d: Dashboard }) {
  return (
    <Section id="recent" title="Recently watched and read" action={<ViewAll href="/diary" />}>
      {d.recent.length ? <RecentRail items={d.recent} dateFormat={d.dateFormat as DateFormat} /> : <Empty>Titles you finish appear here, with your rating and review.</Empty>}
    </Section>
  );
}

function WatchlistCards({ items, df, showPriority }: { items: Dashboard["watchlist"]; df: string; showPriority?: boolean }) {
  return (
    <Rail label="Watchlist titles">
      {items.map((i) => (
        <RailItem key={i.entryId}>
          <MediaCard
            href={i.href}
            title={i.title}
            posterUrl={i.posterUrl}
            actions={
              <>
                <StartAction entryId={i.entryId} label={`${isRead(i.type) ? "Start reading" : "Start watching"} ${i.title}`} />
                <RemoveAction entryId={i.entryId} title={i.title} />
              </>
            }
            meta={
              <>
                <p className="flex flex-wrap items-center gap-x-2">
                  <TypeLabel type={i.type} />
                  {i.minutes != null && <span className="tabular-nums">{formatMinutes(i.minutes)}</span>}
                </p>
                {showPriority ? <PrioritySelect entryId={i.entryId} value={i.priority} title={i.title} /> : null}
                <p className="tabular-nums">Added {shortDate(i.added, df)}</p>
              </>
            }
          />
        </RailItem>
      ))}
    </Rail>
  );
}

export function UpNextSection({ d }: { d: Dashboard }) {
  const ok = wants(d);
  const pool = d.watchlist.filter((i) => ok(i.type));
  const high = pool.filter((i) => i.priority === "very_high" || i.priority === "high");
  const items = (high.length >= 4 ? high : pool).slice(0, 16);
  return (
    <Section id="up-next" title="Up next" sub={high.length ? "Highest priority on your watchlist first" : "From your watchlist"} action={<><PickForMe items={d.watchlist} /><ViewAll href="/watchlist" /></>}>
      {items.length ? <WatchlistCards items={items} df={d.dateFormat} showPriority /> : <Empty>Your watchlist is empty. Add titles from <Link href="/discover" className="text-accent hover:underline">Discover</Link> or the search above.</Empty>}
    </Section>
  );
}

export function RecentlyAddedSection({ d }: { d: Dashboard }) {
  const items = [...d.watchlist].sort((a, b) => b.added.localeCompare(a.added)).slice(0, 12);
  return (
    <Section id="recently-added" title="Recently added to your watchlist" action={<ViewAll href="/watchlist" />}>
      {items.length ? <WatchlistCards items={items} df={d.dateFormat} /> : <Empty>Nothing added yet.</Empty>}
    </Section>
  );
}

export function RailSectionSkeleton({ title }: { title: string }) {
  return (
    <section className="space-y-3" aria-busy>
      <h2 className="text-lg font-medium tracking-tight">{title}</h2>
      <RailSkeleton />
    </section>
  );
}

export async function RecommendedSection({ d }: { d: Dashboard }) {
  const rows = await getRecommendations(d);
  const inLibrary = [...d.inLibrary];
  return (
    <Section id="recommended" title="Recommended for you" action={<ViewAll href="/discover">Discover more</ViewAll>}>
      {rows.length ? (
        <div className="space-y-8">
          {rows.map((r) => (
            <div key={r.key} className="space-y-3">
              <div className="flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-medium">{r.title}</h3>
                  <p className="text-xs text-muted">{r.reason}</p>
                </div>
                {r.href && <ViewAll href={r.href}>More</ViewAll>}
              </div>
              <SummaryRail items={r.items.slice(0, 20)} inLibrary={inLibrary} label={r.title} />
            </div>
          ))}
        </div>
      ) : (
        <Empty>Rate a few titles or pick favourite genres in <Link href="/settings" className="text-accent hover:underline">Settings</Link> and recommendations will appear here. If you have, the metadata services may be unreachable right now.</Empty>
      )}
    </Section>
  );
}

export async function UpcomingSection({ d, today }: { d: Dashboard; today: string }) {
  const ok = wants(d);
  const tracked = d.upcoming.filter((u) => ok(u.type)).slice(0, 16);
  const soon = (await getSection("upcoming")).filter((m) => ok(m.type) && !d.inLibrary.has(summaryHref(m)));
  return (
    <Section id="upcoming" title="Upcoming releases" sub="New episodes and releases for titles you track, then what's coming soon">
      {tracked.length ? (
        <Rail label="Upcoming for titles you track">
          {tracked.map((u) => {
            const n = daysUntil(today, u.date);
            return (
              <RailItem key={u.key}>
                <MediaCard
                  href={u.href}
                  title={u.title}
                  posterUrl={u.posterUrl}
                  badge={<span className="rounded-md bg-black/75 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white">{countdown(n)}</span>}
                  meta={
                    <>
                      <p>{u.label}</p>
                      <p className="tabular-nums">{formatDate(u.date, d.dateFormat as DateFormat)}</p>
                    </>
                  }
                />
              </RailItem>
            );
          })}
        </Rail>
      ) : (
        <Empty>No release dates yet for titles you track. Airing shows and announced sequels appear here once they have a date.</Empty>
      )}
      {soon.length > 0 && (
        <div className="space-y-3 pt-4">
          <h3 className="text-sm font-medium">Coming soon</h3>
          <SummaryRail items={soon.slice(0, 20)} inLibrary={[]} label="Coming soon" />
        </div>
      )}
    </Section>
  );
}

export async function TrendingSection({ d }: { d: Dashboard }) {
  const initial = (await getSection("trending")).filter((m) => wants(d)(m.type));
  return (
    <Section id="trending" title="Trending and popular" action={<ViewAll href="/discover">Discover</ViewAll>}>
      <TrendingRail initial={initial} inLibrary={[...d.inLibrary]} types={d.prefs.types} />
    </Section>
  );
}

export function ActivitySection({ d }: { d: Dashboard }) {
  const chart = d.weekly.map((w) => ({ week: shortDate(w.week, d.dateFormat), hours: Math.round(w.minutes / 6) / 10 }));
  return (
    <Section id="activity" title="Activity and insights" action={<ViewAll href="/stats">Statistics</ViewAll>}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="rounded-xl bg-surface p-4">
          <h3 className="mb-3 text-sm font-medium">Recent activity</h3>
          {d.feed.length ? (
            <ul className="space-y-2.5 text-sm">
              {d.feed.map((f) => (
                <li key={f.key} className="flex gap-3">
                  <span className="w-14 shrink-0 text-xs tabular-nums leading-5 text-muted">{shortDate(f.date, d.dateFormat)}</span>
                  <span className="min-w-0">
                    <span className="text-muted">{f.verb}</span> <Link href={f.href} className="hover:underline">{f.title}</Link>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Your logs, ratings and reviews will show here.</p>
          )}
        </div>
        <div className="space-y-4 rounded-xl bg-surface p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium">Hours per week</h3>
              <p className="text-xs text-muted">Last 12 weeks</p>
            </div>
            {d.streak > 0 && (
              <p className="flex items-center gap-1.5 text-sm">
                <Flame className="size-4 text-accent" aria-hidden />
                <span className="tabular-nums">{d.streak}</span> day streak
              </p>
            )}
          </div>
          <SimpleBarChart data={chart} x="week" y="hours" label="Hours watched per week" unit="h" height={140} />
          {d.insights.length > 0 && (
            <ul className="space-y-1.5 border-t border-border pt-3 text-sm">
              {d.insights.map((i) => (
                <li key={i.text}>
                  <Link href={i.href} className="hover:underline">{i.text}</Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Section>
  );
}

export function GoalsSection({ d, today }: { d: Dashboard; today: string }) {
  const goals = d.data.goals.filter((g) => g.endsOn >= today).slice(0, 6);
  const backlog = d.data.entries.filter((e) => e.status === "planned").length;
  const year = today.slice(0, 4);
  const newGoal = <GoalForm defaults={{ starts_on: `${year}-01-01`, ends_on: `${year}-12-31` }} trigger={<Button size="sm" variant="secondary"><Plus aria-hidden /> New goal</Button>} />;
  return (
    <Section id="goals" title="Goals" action={<>{newGoal}<ViewAll href="/goals">Manage</ViewAll></>}>
      {goals.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {goals.map((g) => {
            const p = goalProgress(g, { events: d.data.events, reviewDates: d.data.reviews, backlogNow: backlog }, today);
            const hours = g.metric === "minutes";
            const remaining = Math.max(0, g.target - p.current);
            return (
              <li key={g.id} className="space-y-2 rounded-xl bg-surface p-4">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{goalTitle(g)}</span>
                  <span className="tabular-nums text-muted">{p.percent}%</span>
                </div>
                <ProgressBar value={p.percent} label={goalTitle(g)} />
                <p className="text-xs tabular-nums text-muted">
                  {fmt(hours ? Math.round(p.current / 60) : p.current)} of {fmt(hours ? g.target / 60 : g.target)}
                  {hours ? " hours" : ""}. {p.done ? "Done" : `${fmt(hours ? Math.ceil(remaining / 60) : remaining)} to go, ${p.daysLeft} days left`}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>No active goals. Set one for the year, like 52 movies or 20 books.</Empty>
      )}
    </Section>
  );
}
