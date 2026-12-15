"use client";

import { LIBRARY_STATUSES, PRIORITIES, PRIORITY_LABELS, genericStatusLabel, type MediaType } from "@watchd/core";
import { CheckSquare, Heart, Square, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { bulkUpdate } from "@/actions/library";
import { RatingBadge } from "@/components/media/rating-input";
import { Poster } from "@/components/media/poster";
import { DemoBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export interface LibraryItem {
  id: string;
  href: string;
  title: string;
  posterUrl: string | null;
  type: MediaType;
  typeLabel: string;
  statusLabel: string;
  year: number | null;
  genres: string[];
  rating: number | null;
  priority: string | null;
  progressPct: number | null;
  progressText: string | null;
  isFavourite: boolean;
  isDemo: boolean;
  tags: string[];
  added: string;
  completed: string | null;
  runtime: number | null;
}

/** Library grid/list/table with multi-select and bulk actions. */
export function LibraryView({ items, view }: { items: LibraryItem[]; view: "grid" | "list" | "table" }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [tag, setTag] = useState("");
  const selecting = selected.size > 0;

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const run = (action: Parameters<typeof bulkUpdate>[0]["action"], value?: string) =>
    start(async () => {
      const r = await bulkUpdate({ ids: [...selected], action, value });
      setMsg(r.error ?? `Updated ${r.data?.changed ?? selected.size} ${selected.size === 1 ? "title" : "titles"}.`);
      if (!r.error) setSelected(new Set());
    });

  const Check = ({ item }: { item: LibraryItem }) => (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected.has(item.id)}
      aria-label={`Select ${item.title}`}
      onClick={(e) => { e.preventDefault(); toggle(item.id); }}
      className={cn("rounded-md p-0.5 text-muted hover:text-foreground", selected.has(item.id) && "text-accent")}
    >
      {selected.has(item.id) ? <CheckSquare className="size-4" aria-hidden /> : <Square className="size-4" aria-hidden />}
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex min-h-9 flex-wrap items-center gap-2 text-sm">
        <Button size="sm" variant="ghost" onClick={() => setSelected(selected.size === items.length ? new Set() : new Set(items.map((i) => i.id)))}>
          {selected.size === items.length ? "Select none" : "Select all on page"}
        </Button>
        {selecting && (
          <div role="toolbar" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2 rounded-lg border border-accent/40 bg-accent/5 px-2 py-1 animate-rise">
            <span className="px-1 font-medium">{selected.size} selected</span>
            <Select aria-label="Set status" className="h-8 w-auto text-xs" value="" onChange={(e) => e.target.value && run("status", e.target.value)} disabled={pending}>
              <option value="">Set status…</option>
              {LIBRARY_STATUSES.map((s) => <option key={s} value={s}>{genericStatusLabel(s)}</option>)}
            </Select>
            <Select aria-label="Set priority" className="h-8 w-auto text-xs" value="" onChange={(e) => e.target.value && run("priority", e.target.value === "none" ? "" : e.target.value)} disabled={pending}>
              <option value="">Set priority…</option>
              <option value="none">No priority</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
            </Select>
            <Select aria-label="Set visibility" className="h-8 w-auto text-xs" value="" onChange={(e) => e.target.value && run("visibility", e.target.value)} disabled={pending}>
              <option value="">Visibility…</option>
              <option value="public">Public</option>
              <option value="private">Private</option>
            </Select>
            <Button size="sm" variant="ghost" onClick={() => run("favourite")} disabled={pending}><Heart aria-hidden /> Favourite</Button>
            <Button size="sm" variant="ghost" onClick={() => run("unfavourite")} disabled={pending}>Unfavourite</Button>
            <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (tag.trim()) run("add_tag", tag); }}>
              <Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="tag" aria-label="Tag" className="h-8 w-24 text-xs" />
              <Button size="sm" variant="ghost" type="submit" disabled={pending || !tag.trim()}>Add tag</Button>
              <Button size="sm" variant="ghost" type="button" onClick={() => tag.trim() && run("remove_tag", tag)} disabled={pending || !tag.trim()}>Remove tag</Button>
            </form>
            <ConfirmButton size="sm" variant="ghost" className="text-danger" onConfirm={() => run("remove")} confirmLabel={`Remove ${selected.size}?`} disabled={pending}>Remove</ConfirmButton>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} aria-label="Clear selection"><X aria-hidden /></Button>
          </div>
        )}
        {msg && <span role="status" className="text-xs text-muted">{msg}</span>}
      </div>

      {view === "grid" ? (
        <ul className={cn("grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6", pending && "opacity-70")}>
          {items.map((r) => (
            <li key={r.id} className="group relative">
              <Link href={r.href} className="block space-y-1.5">
                <div className={cn("relative rounded-lg", selected.has(r.id) && "ring-2 ring-accent ring-offset-2 ring-offset-background")}>
                  <Poster src={r.posterUrl} alt={r.title} className="transition-transform duration-200 group-hover:-translate-y-0.5" />
                  <div className="absolute left-1.5 top-1.5 flex gap-1">{r.isDemo && <DemoBadge />}</div>
                  {r.isFavourite && <Heart className="absolute bottom-1.5 right-1.5 size-4 fill-accent text-accent drop-shadow" aria-label="Favourite" />}
                </div>
                {r.progressPct != null && r.progressPct < 100 && <ProgressBar value={r.progressPct} label={`${r.title} progress`} />}
                <p className="line-clamp-2 text-sm font-medium leading-tight">{r.title}</p>
                <p className="flex items-center gap-2 text-xs text-muted">{r.statusLabel} <RatingBadge rating={r.rating} /></p>
              </Link>
              <div className={cn("absolute right-1 top-1 rounded-md bg-background/80 backdrop-blur transition-opacity", selecting ? "opacity-100" : "opacity-0 focus-within:opacity-100 group-hover:opacity-100")}>
                <Check item={r} />
              </div>
            </li>
          ))}
        </ul>
      ) : view === "list" ? (
        <ul className={cn("divide-y divide-border rounded-[var(--radius-card)] border border-border bg-surface", pending && "opacity-70")}>
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-3 p-3">
              <Check item={r} />
              <Link href={r.href} className="w-12 shrink-0"><Poster src={r.posterUrl} alt={r.title} /></Link>
              <div className="min-w-0 flex-1 space-y-1">
                <Link href={r.href} className="flex items-center gap-2 font-medium hover:underline"><span className="truncate">{r.title}</span>{r.isDemo && <DemoBadge />}</Link>
                <p className="text-xs text-muted">{r.typeLabel} · {r.year ?? "Year unknown"}{r.genres.length ? ` · ${r.genres.join(", ")}` : ""}</p>
                {r.progressPct != null && <div className="flex max-w-60 items-center gap-2"><ProgressBar value={r.progressPct} label={`${r.title} progress`} /><span className="text-[11px] tabular-nums text-muted">{r.progressText}</span></div>}
              </div>
              <div className="hidden text-right text-sm sm:block">
                <p>{r.statusLabel}</p>
                <p className="flex items-center justify-end gap-2 text-xs text-muted">{r.priority}<RatingBadge rating={r.rating} />{r.isFavourite && <Heart className="size-3 fill-accent text-accent" aria-label="Favourite" />}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className={cn("overflow-x-auto rounded-[var(--radius-card)] border border-border", pending && "opacity-70")}>
          <table className="w-full text-sm">
            <thead className="bg-surface-raised text-left text-xs text-muted">
              <tr>
                <th className="w-8 px-3 py-2"><span className="sr-only">Select</span></th>
                <th className="px-3 py-2 font-medium">Title</th><th className="px-3 py-2 font-medium">Type</th><th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Progress</th><th className="px-3 py-2 font-medium">Rating</th><th className="px-3 py-2 font-medium">Priority</th>
                <th className="px-3 py-2 font-medium">Year</th><th className="px-3 py-2 font-medium">Added</th><th className="px-3 py-2 font-medium">Completed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((r) => (
                <tr key={r.id} className={cn(selected.has(r.id) && "bg-accent/5")}>
                  <td className="px-3 py-1.5"><Check item={r} /></td>
                  <td className="max-w-72 px-3 py-1.5"><Link href={r.href} className="flex items-center gap-2 hover:underline"><span className="truncate">{r.title}</span>{r.isDemo && <DemoBadge />}{r.isFavourite && <Heart className="size-3 shrink-0 fill-accent text-accent" aria-label="Favourite" />}</Link></td>
                  <td className="px-3 py-1.5 text-muted">{r.typeLabel}</td>
                  <td className="whitespace-nowrap px-3 py-1.5">{r.statusLabel}</td>
                  <td className="px-3 py-1.5 tabular-nums text-muted">{r.progressText ?? "—"}</td>
                  <td className="px-3 py-1.5 tabular-nums">{r.rating ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-muted">{r.priority ?? "—"}</td>
                  <td className="px-3 py-1.5 tabular-nums text-muted">{r.year ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-muted">{r.added}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-muted">{r.completed ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
