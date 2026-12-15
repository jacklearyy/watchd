import {
  MEDIA_TYPES,
  MEDIA_TYPE_META,
  WEEKDAYS,
  activityByDay,
  addDays,
  endOfMonth,
  formatDate,
  monthLabel,
  startOfMonth,
  startOfWeek,
  streaks,
  type MediaType,
} from "@watchd/core";
import { ChevronLeft, ChevronRight, Flame, NotebookPen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActivityHeatmap } from "@/components/charts/heatmap";
import { Poster } from "@/components/media/poster";
import { RatingBadge } from "@/components/media/rating-input";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/tabs";
import { describeEvent } from "@/app/(app)/media/[source]/[id]/history";
import { requireUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { userToday } from "@/lib/today";
import { loadUserData } from "@/lib/user-data";
import { cn } from "@/lib/utils";
import { AddDiaryEntry, DiaryEntryActions } from "./diary-client";

export const metadata: Metadata = { title: "Diary" };

const VIEWS = ["day", "week", "month", "year", "calendar", "timeline"] as const;
type View = (typeof VIEWS)[number];

type Item = {
  id: string;
  kind: string;
  date: string;
  title: string;
  href: string;
  posterUrl: string | null;
  type: MediaType;
  label: string;
  minutes: number | null;
  estimated: boolean;
  note: string | null;
  isRepeat: boolean;
  isDemo: boolean;
  rating?: number | null;
  editable: boolean;
};

export default async function DiaryPage({ searchParams }: PageProps<"/diary">) {
  if (!isSupabaseConfigured) return <EmptyState icon={NotebookPen} title="Connect Supabase to keep a diary" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  const user = await requireUser("/diary");
  const [profile, data, today] = await Promise.all([getOwnProfile(user.id), loadUserData(user.id), userToday()]);
  const df = profile?.date_format ?? "d MMM yyyy";
  const ws = (profile?.week_starts_on ?? 1) as 0 | 1;
  const sp = await searchParams;
  const view: View = VIEWS.includes(sp.view as View) ? (sp.view as View) : "month";
  const type = MEDIA_TYPES.includes(sp.type as MediaType) ? (sp.type as MediaType) : "all";
  const anchor = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;

  // Diary entries: every logged event plus published reviews.
  const db = await createClient();
  const { data: revs } = await db.from("reviews").select("id, rating, published_at, is_demo, media:media_items!inner(id, type, title, poster_url, media_external_ids(source, external_id))").eq("user_id", user.id).not("published_at", "is", null);
  const { mediaHref } = await import("@/lib/media-key");
  const items: Item[] = [
    ...data.events.map((e) => ({
      id: e.id,
      kind: e.kind,
      date: e.date,
      title: e.title,
      href: e.href,
      posterUrl: e.posterUrl,
      type: e.type,
      label: describeEvent(e.kind, e.type, e.quantity, e.episode),
      minutes: e.minutes,
      estimated: e.runtimeSource === "estimated",
      note: e.note,
      isRepeat: e.isRepeat,
      isDemo: e.isDemo,
      editable: true,
    })),
    ...((revs ?? []) as any[]).map((r) => ({
      id: r.id,
      kind: "review",
      date: (r.published_at as string).slice(0, 10),
      title: r.media.title,
      href: mediaHref(r.media.media_external_ids, r.media.id),
      posterUrl: r.media.poster_url,
      type: r.media.type as MediaType,
      label: "Published a review",
      minutes: null,
      estimated: false,
      note: null,
      isRepeat: false,
      isDemo: r.is_demo,
      rating: r.rating != null ? r.rating / 2 : null,
      editable: false,
    })),
  ].filter((i) => type === "all" || i.type === type);

  let from: string, to: string, prev: string, next: string, heading: string;
  switch (view) {
    case "day":
      from = to = anchor; prev = addDays(anchor, -1); next = addDays(anchor, 1); heading = formatDate(anchor, df); break;
    case "week":
      from = startOfWeek(anchor, ws); to = addDays(from, 6); prev = addDays(from, -7); next = addDays(from, 7); heading = `${formatDate(from, df)} – ${formatDate(to, df)}`; break;
    case "year":
      from = `${anchor.slice(0, 4)}-01-01`; to = `${anchor.slice(0, 4)}-12-31`; prev = `${Number(anchor.slice(0, 4)) - 1}-01-01`; next = `${Number(anchor.slice(0, 4)) + 1}-01-01`; heading = anchor.slice(0, 4); break;
    case "timeline":
      from = "0000-01-01"; to = "9999-12-31"; prev = next = anchor; heading = "Everything"; break;
    default: {
      from = startOfMonth(anchor); to = endOfMonth(anchor);
      prev = startOfMonth(addDays(from, -1)); next = addDays(to, 1); heading = monthLabel(anchor.slice(0, 7), true);
    }
  }
  const inPeriod = items.filter((i) => i.date >= from && i.date <= to).sort((a, b) => b.date.localeCompare(a.date));
  const s = streaks(data.events.map((e) => e.date), today);
  const counts = activityByDay(data.events);
  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ view, type, date: anchor, ...patch });
    if (p.get("type") === "all") p.delete("type");
    return `/diary?${p}`;
  };
  const minutes = inPeriod.reduce((a, i) => a + (i.kind === "movie_watch" || i.kind === "episode_watch" ? i.minutes ?? 0 : 0), 0);

  const byDay = new Map<string, Item[]>();
  for (const i of inPeriod) byDay.set(i.date, [...(byDay.get(i.date) ?? []), i]);
  const entries = data.entries.map((e) => ({ id: e.id, title: e.title, type: e.type }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Diary" description="Every watch, episode, chapter, completion and review, in order." actions={<AddDiaryEntry entries={entries} today={today} />} />

      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <Card className="p-4"><ActivityHeatmap counts={counts} today={today} weekStartsOn={ws} /></Card>
        <Card className="flex gap-6 p-4 md:flex-col md:gap-3">
          <div><p className="flex items-center gap-1 text-xs text-muted"><Flame className="size-3.5 text-accent" aria-hidden /> Current streak</p><p className="text-2xl font-semibold tabular-nums">{s.current} <span className="text-sm font-normal text-muted">days</span></p></div>
          <div><p className="text-xs text-muted">Longest streak</p><p className="text-2xl font-semibold tabular-nums">{s.longest} <span className="text-sm font-normal text-muted">days</span></p></div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="View" current={view} options={VIEWS.map((v) => ({ key: v, label: v[0]!.toUpperCase() + v.slice(1), href: qs({ view: v }) }))} />
        <Segmented label="Media type" current={type} options={[{ key: "all", label: "All", href: qs({ type: "all" }) }, ...MEDIA_TYPES.map((t) => ({ key: t, label: MEDIA_TYPE_META[t].plural, href: qs({ type: t }) }))]} />
      </div>

      {view !== "timeline" && (
        <div className="flex items-center justify-between">
          <Link href={qs({ date: prev })} className="rounded-lg p-2 text-muted hover:bg-surface-raised hover:text-foreground" aria-label="Previous period"><ChevronLeft className="size-5" /></Link>
          <div className="text-center">
            <h2 className="font-semibold">{heading}</h2>
            <p className="text-xs text-muted">{inPeriod.length} {inPeriod.length === 1 ? "entry" : "entries"}{minutes ? ` · ${Math.round(minutes / 6) / 10} h watched` : ""}</p>
          </div>
          <Link href={qs({ date: next })} className={cn("rounded-lg p-2 text-muted hover:bg-surface-raised hover:text-foreground", next > today && "pointer-events-none opacity-30")} aria-label="Next period" aria-disabled={next > today}><ChevronRight className="size-5" /></Link>
        </div>
      )}

      {view === "calendar" ? (
        <CalendarMonth anchor={anchor} today={today} byDay={byDay} ws={ws} qs={qs} />
      ) : inPeriod.length === 0 ? (
        <EmptyState icon={NotebookPen} title="Nothing logged in this period" description="Log a watch, an episode or a reading session and it appears here automatically. You can also add backdated entries." />
      ) : (
        <ol className="space-y-6">
          {[...byDay.entries()].map(([day, list]) => (
            <li key={day}>
              <h3 className="sticky top-14 z-10 -mx-1 mb-2 bg-background/90 px-1 py-1 text-xs font-semibold uppercase tracking-wider text-muted backdrop-blur">
                {WEEKDAYS[new Date(`${day}T00:00:00`).getDay()]}, {formatDate(day, df)}
              </h3>
              <ul className="space-y-2">
                {list.map((i) => (
                  <li key={`${i.kind}-${i.id}`} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-2.5">
                    <Link href={i.href} className="w-10 shrink-0"><Poster src={i.posterUrl} alt={i.title} /></Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={i.href} className="truncate text-sm font-medium hover:underline">{i.title}</Link>
                        {i.isRepeat && <Badge tone="accent">{MEDIA_TYPE_META[i.type].kind === "watch" ? "Rewatch" : "Reread"}</Badge>}
                        {i.isDemo && <DemoBadge />}
                      </div>
                      <p className="text-xs text-muted">
                        <span className="mr-1 inline-block size-2 rounded-full" style={{ background: `var(--type-${i.type})` }} aria-hidden />
                        {MEDIA_TYPE_META[i.type].label} · {i.label}
                        {i.minutes ? ` · ${i.minutes} min${i.estimated ? " (est.)" : ""}` : ""}
                        {i.rating != null && <> · <RatingBadge rating={i.rating} /></>}
                      </p>
                      {i.note && <p className="mt-0.5 text-xs italic text-muted">“{i.note}”</p>}
                    </div>
                    {i.editable && <DiaryEntryActions id={i.id} date={i.date} note={i.note} minutes={i.minutes} today={today} title={i.title} />}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function CalendarMonth({ anchor, today, byDay, ws, qs }: { anchor: string; today: string; byDay: Map<string, Item[]>; ws: 0 | 1; qs: (p: Record<string, string>) => string }) {
  const first = startOfMonth(anchor);
  const last = endOfMonth(anchor);
  const start = startOfWeek(first, ws);
  const cells: string[] = [];
  for (let d = start; d <= last || cells.length % 7 !== 0; d = addDays(d, 1)) cells.push(d);
  const names = ws === 1 ? [...WEEKDAYS.slice(1), WEEKDAYS[0]!] : WEEKDAYS;
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-border">
      <div className="grid grid-cols-7 bg-surface-raised text-center text-xs text-muted">
        {names.map((n) => <div key={n} className="py-2">{n.slice(0, 3)}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-px bg-border">
        {cells.map((d) => {
          const list = byDay.get(d) ?? [];
          const out = d.slice(0, 7) !== anchor.slice(0, 7);
          return (
            <Link key={d} href={qs({ view: "day", date: d })} className={cn("min-h-24 bg-surface p-1.5 transition-colors hover:bg-surface-raised", out && "opacity-40")} aria-label={`${d}: ${list.length} entries`}>
              <span className={cn("inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums", d === today && "bg-accent font-semibold text-accent-foreground")}>{Number(d.slice(8))}</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {list.slice(0, 3).map((i) => (
                  <div key={`${i.kind}${i.id}`} className="w-[calc(33%-0.2rem)] min-w-5"><Poster src={i.posterUrl} alt={i.title} className="rounded" /></div>
                ))}
                {list.length > 3 && <span className="text-[10px] text-muted">+{list.length - 3}</span>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
