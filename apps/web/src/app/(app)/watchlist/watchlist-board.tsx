"use client";

import { PRIORITIES, PRIORITY_LABELS, formatDate, pickRandom, type DateFormat, type MediaType } from "@watchd/core";
import { ArrowDown, ArrowUp, GripVertical, ListOrdered, Play, Shuffle, X } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { updateEntryDetails } from "@/actions/library";
import { reorderQueue, setPriority, setQueued, startNow } from "@/actions/watchlist";
import { Poster } from "@/components/media/poster";
import { DemoBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { SectionHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";
import { formatMinutesClient } from "./format";

export interface WatchItem {
  id: string;
  title: string;
  href: string;
  posterUrl: string | null;
  type: MediaType;
  typeLabel: string;
  year: number | null;
  priority: string | null;
  queuePosition: number | null;
  plannedStartOn: string | null;
  notes: string | null;
  added: string;
  minutes: number | null;
  estimated: boolean;
  length: string | null;
  isDemo: boolean;
}

export function WatchlistBoard({ queue, items, dateFormat }: { queue: WatchItem[]; items: WatchItem[]; dateFormat: DateFormat }) {
  const [pending, start] = useTransition();
  const [order, setOrder] = useOptimistic(queue);
  const [dragging, setDragging] = useState<string | null>(null);
  const [random, setRandom] = useState<WatchItem | null>(null);
  const [editing, setEditing] = useState<WatchItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ error?: string }>) => start(async () => { setError(null); const r = await fn(); if (r.error) setError(r.error); });
  const commit = (next: WatchItem[]) => run(async () => { setOrder(next); return reorderQueue(next.map((i) => i.id)); });
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it!);
    commit(next);
  };

  return (
    <div className={cn("grid gap-8 lg:grid-cols-[380px_1fr]", pending && "cursor-progress")}>
      <section aria-labelledby="queue-heading">
        <SectionHeader title="Up next" action={<span className="text-xs text-muted">Drag or use arrows to reorder</span>} />
        <h2 id="queue-heading" className="sr-only">Priority queue</h2>
        {order.length === 0 ? (
          <p className="rounded-[var(--radius-card)] border border-dashed border-border p-4 text-sm text-muted">Your queue is empty. Use <ListOrdered className="inline size-3.5" aria-label="queue" /> on any item to line it up next.</p>
        ) : (
          <ol className="space-y-2">
            {order.map((it, i) => (
              <li
                key={it.id}
                draggable
                onDragStart={(e) => { setDragging(it.id); e.dataTransfer.effectAllowed = "move"; }}
                onDragEnd={() => setDragging(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const from = order.findIndex((x) => x.id === dragging); if (from >= 0 && from !== i) move(from, i); setDragging(null); }}
                className={cn("flex items-center gap-2 rounded-[var(--radius-card)] border border-border bg-surface p-2 transition-opacity", dragging === it.id && "opacity-40")}
              >
                <GripVertical className="size-4 shrink-0 cursor-grab text-muted" aria-hidden />
                <span className="w-5 text-center text-xs font-semibold tabular-nums text-accent">{i + 1}</span>
                <Link href={it.href} className="w-9 shrink-0"><Poster src={it.posterUrl} alt={it.title} /></Link>
                <div className="min-w-0 flex-1">
                  <Link href={it.href} className="line-clamp-2 text-sm font-medium leading-tight hover:underline">{it.title}</Link>
                  <p className="text-xs text-muted">{it.typeLabel}{it.minutes != null ? ` · ${it.estimated ? "~" : ""}${formatMinutesClient(it.minutes)}` : ""}</p>
                </div>
                <div className="flex">
                  <Button size="icon" variant="ghost" className="size-7" aria-label={`Move ${it.title} up`} disabled={i === 0 || pending} onClick={() => move(i, i - 1)}><ArrowUp aria-hidden /></Button>
                  <Button size="icon" variant="ghost" className="size-7" aria-label={`Move ${it.title} down`} disabled={i === order.length - 1 || pending} onClick={() => move(i, i + 1)}><ArrowDown aria-hidden /></Button>
                  <Button size="icon" variant="ghost" className="size-7" aria-label={`Start ${it.title}`} title="Start now" onClick={() => run(() => startNow(it.id))}><Play aria-hidden /></Button>
                  <Button size="icon" variant="ghost" className="size-7" aria-label={`Remove ${it.title} from queue`} onClick={() => run(() => setQueued(it.id, false))}><X aria-hidden /></Button>
                </div>
              </li>
            ))}
          </ol>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      </section>

      <section aria-label="Backlog">
        <SectionHeader
          title="Backlog"
          action={<Button size="sm" variant="secondary" onClick={() => setRandom(pickRandom(items))} disabled={items.length === 0}><Shuffle aria-hidden /> Pick something at random</Button>}
        />
        {random && (
          <div role="status" className="mb-4 flex items-center gap-4 rounded-[var(--radius-card)] border border-accent/40 bg-accent/5 p-3 animate-rise">
            <div className="w-14 shrink-0"><Poster src={random.posterUrl} alt={random.title} /></div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-accent">Tonight&apos;s pick</p>
              <Link href={random.href} className="font-medium hover:underline">{random.title}</Link>
              <p className="text-xs text-muted">{random.typeLabel}{random.minutes != null ? ` · ${formatMinutesClient(random.minutes)}` : ""}</p>
            </div>
            <Button size="sm" onClick={() => run(() => startNow(random.id))}><Play aria-hidden /> Start</Button>
            <Button size="sm" variant="ghost" onClick={() => setRandom(pickRandom(items))}>Again</Button>
          </div>
        )}
        <ul className="divide-y divide-border rounded-[var(--radius-card)] border border-border bg-surface">
          {items.map((it) => (
            <li key={it.id} className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
              <Link href={it.href} className="w-11 shrink-0"><Poster src={it.posterUrl} alt={it.title} /></Link>
              <div className="min-w-0 flex-1">
                <Link href={it.href} className="flex items-center gap-2 text-sm font-medium hover:underline"><span className="truncate">{it.title}</span>{it.isDemo && <DemoBadge />}</Link>
                <p className="text-xs text-muted">
                  {[it.typeLabel, it.year, it.minutes != null ? `${it.estimated ? "~" : ""}${formatMinutesClient(it.minutes)}` : it.length, `Added ${formatDate(it.added, dateFormat)}`, it.plannedStartOn && `Planned ${formatDate(it.plannedStartOn, dateFormat)}`].filter(Boolean).join(" · ")}
                </p>
                {it.notes && <p className="mt-0.5 line-clamp-1 text-xs italic text-muted">{it.notes}</p>}
              </div>
              <label className="sr-only" htmlFor={`p-${it.id}`}>Priority for {it.title}</label>
              <Select id={`p-${it.id}`} value={it.priority ?? ""} onChange={(e) => run(() => setPriority(it.id, e.target.value || null))} className="h-8 w-32 text-xs">
                <option value="">No priority</option>
                {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
              </Select>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" aria-pressed={it.queuePosition != null} title={it.queuePosition != null ? "In your up next queue" : "Add to up next"} onClick={() => run(() => setQueued(it.id, it.queuePosition == null))}>
                  <ListOrdered className={cn(it.queuePosition != null && "text-accent")} aria-hidden /><span className="sr-only">Queue</span>
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(it)}>Notes</Button>
                <Button size="sm" variant="secondary" onClick={() => run(() => startNow(it.id))}><Play aria-hidden /> {it.type === "book" || it.type === "manga" ? "Start reading" : "Start watching"}</Button>
              </div>
            </li>
          ))}
          {items.length === 0 && <li className="p-4 text-sm text-muted">Nothing matches these filters.</li>}
        </ul>
      </section>

      <Dialog open={editing != null} onOpenChange={(o) => !o && setEditing(null)} title="Plan it" description={editing?.title}>
        {editing && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(async () => { const r = await updateEntryDetails(editing.id, f); if (!r.error) setEditing(null); return r; }); }}>
            <Field label="Planned start date" htmlFor="planned_start_on"><Input id="planned_start_on" name="planned_start_on" type="date" defaultValue={editing.plannedStartOn ?? ""} /></Field>
            <Field label="Priority" htmlFor="priority">
              <Select id="priority" name="priority" defaultValue={editing.priority ?? ""}><option value="">None</option>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}</Select>
            </Field>
            <Field label="Notes" htmlFor="notes"><Textarea id="notes" name="notes" rows={4} defaultValue={editing.notes ?? ""} placeholder="Who recommended it, where to watch it…" /></Field>
            <div className="flex justify-end"><Button type="submit" disabled={pending}>Save</Button></div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
