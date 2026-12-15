import { goalProgress, goalTitle, formatDate } from "@watchd/core";
import { Target } from "lucide-react";
import type { Metadata } from "next";
import { DemoBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ProgressBar } from "@/components/ui/progress";
import { requireUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { userToday } from "@/lib/today";
import { fmt, loadUserData } from "@/lib/user-data";
import { GoalActions, GoalForm } from "./goal-form";

export const metadata: Metadata = { title: "Goals" };

export default async function GoalsPage() {
  const user = await requireUser("/goals");
  const [profile, data, today, db] = await Promise.all([getOwnProfile(user.id), loadUserData(user.id), userToday(), createClient()]);
  const df = profile?.date_format ?? "d MMM yyyy";
  const { data: demoIds } = await db.from("goals").select("id").eq("user_id", user.id).eq("is_demo", true);
  const demo = new Set((demoIds ?? []).map((g) => g.id));
  const backlog = data.entries.filter((e) => e.status === "planned").length;
  const active = data.goals.filter((g) => g.endsOn >= today);
  const past = data.goals.filter((g) => g.endsOn < today);
  const year = today.slice(0, 4);

  const render = (list: typeof data.goals) => (
    <ul className="grid gap-3 md:grid-cols-2">
      {list.map((g) => {
        const p = goalProgress(g, { events: data.events, reviewDates: data.reviews, backlogNow: backlog }, today);
        const unit = g.metric === "minutes" ? " hours" : "";
        const show = (n: number) => fmt(g.metric === "minutes" ? Math.round(n / 60) : n);
        return (
          <li key={g.id}>
            <Card className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-2 font-medium">{goalTitle(g)} {demo.has(g.id) && <DemoBadge />}</p>
                  <p className="text-xs text-muted">{formatDate(g.startsOn, df)} – {formatDate(g.endsOn, df)}</p>
                </div>
                <GoalActions goal={g} />
              </div>
              <ProgressBar value={p.percent} label={goalTitle(g)} className="h-2" />
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span><strong className="tabular-nums">{show(p.current)}</strong> <span className="text-muted">of {show(g.target)}{unit} · {p.percent}%</span></span>
                <span className="text-muted">
                  {p.done ? "Goal reached 🎉" : g.endsOn < today ? `Missed by ${show(p.remaining)}${unit}` : `${show(p.remaining)}${unit} to go · ${p.daysLeft} days left${p.perDayNeeded ? ` · ${g.metric === "minutes" ? Math.round((p.perDayNeeded / 60) * 10) / 10 : p.perDayNeeded}/day` : ""}`}
                </span>
              </div>
              {!p.done && g.endsOn >= today && <p className={p.onTrack ? "text-xs text-accent" : "text-xs text-muted"}>{p.onTrack ? "On track" : "Behind schedule"}</p>}
            </Card>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <PageHeader title="Goals" description="Yearly or custom targets, measured from what you log." actions={<GoalForm defaults={{ starts_on: `${year}-01-01`, ends_on: `${year}-12-31` }} />} />
      {data.goals.length === 0 ? (
        <EmptyState icon={Target} title="No goals yet" description="Try “Watch 100 movies this year”, “Read 30 books” or “Reduce the watchlist by 25 titles”." />
      ) : (
        <>
          <section><h2 className="mb-3 text-sm font-semibold">Active</h2>{active.length ? render(active) : <p className="text-sm text-muted">No active goals.</p>}</section>
          {past.length > 0 && <section><h2 className="mb-3 text-sm font-semibold">Past goals</h2>{render(past)}</section>}
        </>
      )}
    </div>
  );
}
