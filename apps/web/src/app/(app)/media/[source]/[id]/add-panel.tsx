"use client";

import { LIBRARY_STATUSES, PRIORITIES, PRIORITY_LABELS, statusLabel, type LibraryStatus, type MediaType } from "@watchd/core";
import { BookmarkPlus, Check, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { addToLibrary } from "@/actions/library";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { ListPicker } from "./list-picker";

/** Shown when the title isn't in the library yet. */
export function AddPanel({ source, externalId, type, lists }: { source: string; externalId: string; type: MediaType; lists: { id: string; name: string; has: boolean }[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<LibraryStatus>(type === "movie" ? "completed" : "in_progress");
  const [priority, setPriority] = useState("medium");

  const run = (s: LibraryStatus, p?: string) =>
    start(async () => {
      setError(null);
      const res = await addToLibrary(source, externalId, s, p ? { priority: p } : undefined);
      if (res.error) setError(res.error);
    });

  return (
    <div className="space-y-3 rounded-[var(--radius-card)] border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="add-status" className="sr-only">Status</label>
        <Select id="add-status" value={status} onChange={(e) => setStatus(e.target.value as LibraryStatus)} className="w-auto">
          {LIBRARY_STATUSES.filter((s) => s !== "repeating").map((s) => (
            <option key={s} value={s}>{statusLabel(s, type)}</option>
          ))}
        </Select>
        <Button onClick={() => run(status)} disabled={pending}>
          <Plus aria-hidden /> {pending ? "Adding…" : "Add to library"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <label htmlFor="add-priority" className="text-sm text-muted">Watchlist priority</label>
        <Select id="add-priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="w-auto">
          {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
        </Select>
        <Button variant="secondary" onClick={() => run("planned", priority)} disabled={pending}>
          <BookmarkPlus aria-hidden /> Add to {type === "book" || type === "manga" ? "reading list" : "watchlist"}
        </Button>
        <ListPicker lists={lists} media={{ source, externalId }} />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {type === "movie" && status === "completed" && <p className="flex items-center gap-1 text-xs text-muted"><Check className="size-3" aria-hidden /> Adding as Completed logs a viewing today. You can change the date in your diary.</p>}
    </div>
  );
}
