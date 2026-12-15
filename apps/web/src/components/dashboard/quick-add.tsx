"use client";

import { LIBRARY_STATUSES, MEDIA_TYPES, MEDIA_TYPE_META, statusLabel, type LibraryStatus, type MediaType } from "@watchd/core";
import type { MediaSummary } from "@watchd/metadata";
import { Check, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { addToLibrary } from "@/actions/library";
import { Poster } from "@/components/media/poster";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Log something without leaving the page: search any media type, pick a status, done. */
export function QuickAdd({ label = "Quick add", variant = "default" }: { label?: string; variant?: "default" | "secondary" }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<MediaType>("movie");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [results, setResults] = useState<{ key: string; items: MediaSummary[]; error?: string } | null>(null);
  const [status, setStatus] = useState<LibraryStatus>("completed");
  const [added, setAdded] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const key = `${type}:${debounced}`;
  useEffect(() => {
    if (debounced.length < 2) return;
    const ctrl = new AbortController();
    fetch(`/api/search?type=${type}&q=${encodeURIComponent(debounced)}`, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json();
        setResults({ key, items: r.ok ? body.results.slice(0, 8) : [], error: r.ok ? undefined : body.error });
      })
      .catch((e: Error) => e.name !== "AbortError" && setResults({ key, items: [], error: "Search failed." }));
    return () => ctrl.abort();
  }, [key, debounced, type]);

  const loading = debounced.length >= 2 && results?.key !== key;
  const items = results?.key === key ? results.items : [];

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Quick add"
      description="Search, choose a status and add it to your library."
      trigger={<Button variant={variant}><Plus aria-hidden /> {label}</Button>}
      className="max-w-xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Media type">
          {MEDIA_TYPES.map((t) => (
            <button key={t} role="radio" aria-checked={t === type} onClick={() => setType(t)} className={cn("rounded-full border px-3 py-1 text-xs", t === type ? "border-accent bg-accent/15" : "border-border text-muted hover:text-foreground")}>
              {MEDIA_TYPE_META[t].plural}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${MEDIA_TYPE_META[type].plural.toLowerCase()}`} aria-label="Search" className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <label htmlFor="qa-status" className="text-muted">Add as</label>
          <Select id="qa-status" value={status} onChange={(e) => setStatus(e.target.value as LibraryStatus)} className="w-auto">
            {LIBRARY_STATUSES.filter((s) => s !== "repeating").map((s) => <option key={s} value={s}>{statusLabel(s, type)}</option>)}
          </Select>
        </div>
        <ul className="max-h-[45dvh] space-y-1 overflow-y-auto" aria-busy={loading}>
          {loading && Array.from({ length: 3 }, (_, i) => <li key={i} className="flex gap-3 p-2"><Skeleton className="h-16 w-11" /><Skeleton className="h-4 w-1/2" /></li>)}
          {!loading && results?.key === key && results.error && <li className="p-2 text-sm text-danger">{results.error}</li>}
          {!loading && debounced.length >= 2 && items.length === 0 && !results?.error && (
            <li className="p-2 text-sm text-muted">No results. <Link href={`/media/new?type=${type}&title=${encodeURIComponent(debounced)}`} className="text-accent hover:underline">Add it manually</Link>.</li>
          )}
          {items.map((r) => {
            const id = `${r.source}:${r.externalId}`;
            return (
              <li key={id} className="flex items-center gap-3 rounded-lg p-2 hover:bg-surface-raised">
                <div className="w-11 shrink-0"><Poster src={r.posterUrl} alt={r.title} /></div>
                <div className="min-w-0 flex-1">
                  <Link href={`/media/${r.source}/${encodeURIComponent(r.externalId)}`} className="line-clamp-1 text-sm font-medium hover:underline" onClick={() => setOpen(false)}>{r.title}</Link>
                  <p className="text-xs text-muted">{r.year ?? "Year unknown"}</p>
                </div>
                {added[id] ? (
                  <span className={cn("flex items-center gap-1 text-xs", added[id] === "ok" ? "text-accent" : "text-danger")}>{added[id] === "ok" ? <><Check className="size-3.5" aria-hidden /> Added</> : added[id]}</span>
                ) : (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => {
                    const res = await addToLibrary(r.source, r.externalId, status);
                    setAdded((a) => ({ ...a, [id]: res.error ?? "ok" }));
                  })}>Add</Button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </Dialog>
  );
}
