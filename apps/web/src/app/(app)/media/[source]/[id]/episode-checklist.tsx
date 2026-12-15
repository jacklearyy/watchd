"use client";

import { Check, ChevronDown } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { markSeason, setProgress, toggleEpisode } from "@/actions/library";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

type Ep = { id: string; season: number; episode: number; title: string | null; airDate: string | null; runtime: number | null; watched: boolean };

/** Expandable seasons with per-episode checkboxes. */
export function EpisodeChecklist({ entryId, episodes, total, today }: { entryId: string; episodes: Ep[]; total: number | null; today: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const seasons = useMemo(() => {
    const map = new Map<number, Ep[]>();
    for (const e of episodes) map.set(e.season, [...(map.get(e.season) ?? []), e]);
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [episodes]);
  const firstOpen = seasons.find(([, eps]) => eps.some((e) => !e.watched))?.[0] ?? seasons[0]?.[0];
  const [open, setOpen] = useState<Set<number>>(new Set(firstOpen != null ? [firstOpen] : []));

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
    });

  if (episodes.length === 0) {
    return (
      <section className="rounded-[var(--radius-card)] border border-dashed border-border p-4 text-sm text-muted">
        <h2 className="mb-1 font-semibold text-foreground">Episodes</h2>
        {total ? (
          <>
            Episode details haven&apos;t been loaded for this title.{" "}
            <button className="text-accent hover:underline" onClick={() => run(() => setProgress(entryId, { value: 0 }))}>Create the checklist</button>
          </>
        ) : (
          "The episode count isn't known yet. Use “Next episode” to log episodes as you go."
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby="episodes-heading" className={cn("space-y-2", pending && "opacity-70")}>
      <h2 id="episodes-heading" className="text-sm font-semibold">Seasons and episodes</h2>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface">
        {seasons.map(([season, eps]) => {
          const watched = eps.filter((e) => e.watched).length;
          const isOpen = open.has(season);
          return (
            <li key={season}>
              <div className="flex items-center gap-3 px-4 py-3">
                <button
                  type="button"
                  className="flex flex-1 items-center gap-3 text-left"
                  aria-expanded={isOpen}
                  aria-controls={`season-${season}`}
                  onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(season)) n.delete(season); else n.add(season); return n; })}
                >
                  <ChevronDown className={cn("size-4 text-muted transition-transform", !isOpen && "-rotate-90")} aria-hidden />
                  <span className="font-medium">{seasons.length === 1 && season === 1 ? "Episodes" : `Season ${season}`}</span>
                  <span className="text-xs tabular-nums text-muted">{watched}/{eps.length}</span>
                  <ProgressBar value={(watched / eps.length) * 100} className="hidden max-w-32 sm:block" label={`Season ${season} progress`} />
                </button>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => markSeason(entryId, season, watched < eps.length))}>
                  {watched < eps.length ? "Mark all watched" : "Unmark all"}
                </Button>
              </div>
              {isOpen && (
                <ul id={`season-${season}`} className="grid gap-px bg-border sm:grid-cols-2">
                  {eps.map((e) => {
                    const future = e.airDate != null && e.airDate > today;
                    return (
                      <li key={e.id} className="flex items-center gap-3 bg-surface px-4 py-2">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={e.watched}
                          aria-label={`Episode ${e.episode}${e.title ? `, ${e.title}` : ""}`}
                          disabled={pending}
                          onClick={() => run(() => toggleEpisode(entryId, e.id, !e.watched))}
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                            e.watched ? "border-accent bg-accent text-accent-foreground" : "border-border hover:border-accent",
                          )}
                        >
                          {e.watched && <Check className="size-3.5" aria-hidden />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className={cn("truncate text-sm", e.watched && "text-muted")}>
                            <span className="tabular-nums text-muted">{e.episode}.</span> {e.title ?? `Episode ${e.episode}`}
                          </p>
                          <p className="text-[11px] text-muted">
                            {[e.airDate && (future ? `Airs ${e.airDate}` : e.airDate), e.runtime && `${e.runtime} min`].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        {!e.watched && (
                          <button type="button" className="text-[11px] text-muted hover:text-accent" disabled={pending} onClick={() => run(() => markSeason(entryId, season, true, e.episode))} title="Mark this and earlier episodes in the season">
                            Up to here
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
