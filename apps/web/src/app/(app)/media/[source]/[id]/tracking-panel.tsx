"use client";

import {
  LIBRARY_STATUSES,
  PRIORITIES,
  PRIORITY_LABELS,
  progressPercent,
  progressText,
  statusLabel,
  type LibraryStatus,
  type MediaType,
} from "@watchd/core";
import { Clapperboard, Heart, ListOrdered, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { logWatch, quickIncrement, removeEntry, setProgress, setRating, toggleFavourite, updateEntryDetails, updateStatus } from "@/actions/library";
import { setQueued } from "@/actions/watchlist";
import { RatingInput } from "@/components/media/rating-input";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { ListPicker } from "./list-picker";

export interface PanelEntry {
  id: string;
  status: LibraryStatus;
  rating: number | null;
  progress: number;
  progressVolume: number | null;
  repeatCount: number;
  isFavourite: boolean;
  startedOn: string | null;
  completedOn: string | null;
  plannedStartOn: string | null;
  priority: string | null;
  notes: string | null;
  tags: string[];
  runtimeOverride: number | null;
  visibility: "public" | "private";
  queued: boolean;
}

export function TrackingPanel({
  entry,
  media,
  lists,
  today,
}: {
  entry: PanelEntry;
  media: { id: string; type: MediaType; title: string; runtimeMinutes: number | null; runtimeIsEstimate: boolean; total: number | null; volumeCount: number | null; isManual: boolean };
  lists: { id: string; name: string; has: boolean }[];
  today: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [watchDate, setWatchDate] = useState(today);
  const [progressValue, setProgressValue] = useState(String(entry.progress));
  const [volume, setVolume] = useState(entry.progressVolume == null ? "" : String(entry.progressVolume));
  const [minutes, setMinutes] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);

  const isSeries = media.type === "tv" || media.type === "anime";
  const isRead = media.type === "book" || media.type === "manga";
  const pct = progressPercent(entry.progress, media.total);

  function run(fn: () => Promise<{ error?: string }>, after?: () => void) {
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
      else after?.();
    });
  }

  return (
    <section aria-label="Your tracking" className={cn("space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 transition-opacity", pending && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="status" className="sr-only">Status</label>
        <Select
          id="status"
          value={entry.status}
          onChange={(e) => run(() => updateStatus(entry.id, e.target.value as LibraryStatus))}
          className="w-auto font-medium"
          disabled={pending}
        >
          {LIBRARY_STATUSES.map((s) => (
            <option key={s} value={s}>{statusLabel(s, media.type)}</option>
          ))}
        </Select>

        <Button
          variant="secondary"
          aria-pressed={entry.isFavourite}
          onClick={() => run(() => toggleFavourite(entry.id, !entry.isFavourite))}
          disabled={pending}
          title={entry.isFavourite ? "Remove from favourites" : "Add to favourites"}
        >
          <Heart className={cn(entry.isFavourite && "fill-accent text-accent")} aria-hidden />
          <span className="hidden sm:inline">{entry.isFavourite ? "Favourite" : "Favourite"}</span>
        </Button>

        {entry.status === "planned" && (
          <Button variant="secondary" onClick={() => run(() => setQueued(entry.id, !entry.queued))} disabled={pending}>
            <ListOrdered aria-hidden /> {entry.queued ? "In up next" : "Add to up next"}
          </Button>
        )}

        <ListPicker lists={lists} media={{ mediaId: media.id }} />

        <Button variant="ghost" onClick={() => setDetailsOpen(true)}>
          <Pencil aria-hidden /> Details
        </Button>
      </div>

      {/* Movies: log viewings (rewatches are separate events). */}
      {media.type === "movie" && (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Date watched" htmlFor="watch-date">
            <Input id="watch-date" type="date" max={today} value={watchDate} onChange={(e) => setWatchDate(e.target.value)} className="w-auto" />
          </Field>
          <Button onClick={() => run(() => logWatch(entry.id, watchDate))} disabled={pending}>
            {entry.status === "completed" ? <RotateCcw aria-hidden /> : <Clapperboard aria-hidden />}
            {entry.status === "completed" ? "Log a rewatch" : "Log a watch"}
          </Button>
          {entry.repeatCount > 0 && <p className="pb-2 text-sm text-muted">Watched {entry.repeatCount + 1} times</p>}
        </div>
      )}

      {/* Series, books and manga: progress with quick increment. */}
      {(isSeries || isRead) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium">{progressText(media.type, entry.progress, media.total)}</span>
            <span className="tabular-nums text-muted">{pct != null ? `${pct}%` : "Total unknown"}</span>
          </div>
          <ProgressBar value={pct} label="Progress" />
          <div className="flex flex-wrap items-end gap-2 pt-1">
            <Button onClick={() => run(() => quickIncrement(entry.id, media.type === "book" ? 10 : 1))} disabled={pending || (media.total != null && entry.progress >= media.total)}>
              <Plus aria-hidden />
              {isSeries ? "Next episode" : media.type === "manga" ? "Next chapter" : "+10 pages"}
            </Button>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => setProgress(entry.id, { value: Number(progressValue), volume: volume === "" ? null : Number(volume), minutes: minutes ? Number(minutes) : null }), () => setMinutes(""));
              }}
            >
              <Field label={isSeries ? "Episodes watched" : media.type === "manga" ? "Current chapter" : "Current page"} htmlFor="progress">
                <Input id="progress" type="number" min={0} max={media.total ?? undefined} value={progressValue} onChange={(e) => setProgressValue(e.target.value)} className="w-28" />
              </Field>
              {media.type === "manga" && (
                <Field label="Volume" htmlFor="volume">
                  <Input id="volume" type="number" min={0} max={media.volumeCount ?? undefined} value={volume} onChange={(e) => setVolume(e.target.value)} className="w-20" />
                </Field>
              )}
              {isRead && (
                <Field label="Minutes read" htmlFor="minutes">
                  <Input id="minutes" type="number" min={0} placeholder="Optional" value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-28" />
                </Field>
              )}
              <Button type="submit" variant="secondary" disabled={pending}>Update</Button>
            </form>
          </div>
          {media.type === "manga" && media.volumeCount != null && <p className="text-xs text-muted">Volume {entry.progressVolume ?? 0} of {media.volumeCount}</p>}
          {entry.repeatCount > 0 && <p className="text-xs text-muted">{media.type === "book" || media.type === "manga" ? "Reread" : "Rewatched"} {entry.repeatCount} {entry.repeatCount === 1 ? "time" : "times"}</p>}
        </div>
      )}

      <div>
        <p className="mb-1.5 text-sm font-medium">Your rating</p>
        <RatingInput key={entry.rating ?? "none"} value={entry.rating} onChange={(v) => run(() => setRating(entry.id, v))} disabled={pending} />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-4">
        <div><dt>Started</dt><dd className="text-foreground">{entry.startedOn ?? "—"}</dd></div>
        <div><dt>Completed</dt><dd className="text-foreground">{entry.completedOn ?? "—"}</dd></div>
        <div><dt>Priority</dt><dd className="text-foreground">{entry.priority ? PRIORITY_LABELS[entry.priority as keyof typeof PRIORITY_LABELS] : "—"}</dd></div>
        <div>
          <dt>Runtime</dt>
          <dd className="text-foreground">
            {entry.runtimeOverride ? `${entry.runtimeOverride} min (your override)` : media.runtimeMinutes ? `${media.runtimeIsEstimate ? "~" : ""}${media.runtimeMinutes} min${media.runtimeIsEstimate ? " (estimated)" : ""}` : "Unknown"}
          </dd>
        </div>
      </dl>
      {entry.tags.length > 0 && <p className="text-xs text-muted">Tags: {entry.tags.join(", ")}</p>}
      {entry.notes && <p className="whitespace-pre-line rounded-lg bg-surface-raised p-3 text-sm">{entry.notes}</p>}

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen} title="Tracking details" description={media.title}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            run(() => updateEntryDetails(entry.id, form), () => setDetailsOpen(false));
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Start date" htmlFor="started_on"><Input id="started_on" name="started_on" type="date" defaultValue={entry.startedOn ?? ""} /></Field>
            <Field label="Completion date" htmlFor="completed_on"><Input id="completed_on" name="completed_on" type="date" defaultValue={entry.completedOn ?? ""} /></Field>
            <Field label="Planned start" htmlFor="planned_start_on"><Input id="planned_start_on" name="planned_start_on" type="date" defaultValue={entry.plannedStartOn ?? ""} /></Field>
            <Field label="Priority" htmlFor="priority">
              <Select id="priority" name="priority" defaultValue={entry.priority ?? ""}>
                <option value="">None</option>
                {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
              </Select>
            </Field>
            {media.type !== "book" && media.type !== "manga" && (
              <Field label={media.type === "movie" ? "Runtime override (min)" : "Episode runtime override (min)"} htmlFor="runtime_override_minutes" hint="Used for future watches when metadata is wrong.">
                <Input id="runtime_override_minutes" name="runtime_override_minutes" type="number" min={1} defaultValue={entry.runtimeOverride ?? ""} />
              </Field>
            )}
            <Field label={media.type === "book" || media.type === "manga" ? "Times reread" : "Times rewatched"} htmlFor="repeat_count">
              <Input id="repeat_count" name="repeat_count" type="number" min={0} defaultValue={entry.repeatCount} />
            </Field>
            <Field label="Visibility" htmlFor="visibility">
              <Select id="visibility" name="visibility" defaultValue={entry.visibility}>
                <option value="public">Public</option>
                <option value="private">Private</option>
              </Select>
            </Field>
          </div>
          <Field label="Tags" htmlFor="tags" hint="Separate with commas."><Input id="tags" name="tags" defaultValue={entry.tags.join(", ")} /></Field>
          <Field label="Personal notes" htmlFor="notes"><Textarea id="notes" name="notes" rows={4} defaultValue={entry.notes ?? ""} /></Field>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex flex-wrap justify-between gap-2">
            <ConfirmButton variant="ghost" className="text-danger" confirmLabel="Remove, including its diary entries?" onConfirm={() => run(() => removeEntry(entry.id), () => router.refresh())}>
              <Trash2 aria-hidden /> Remove from library
            </ConfirmButton>
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save details"}</Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
