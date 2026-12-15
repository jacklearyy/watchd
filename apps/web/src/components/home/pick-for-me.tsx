"use client";

import { MEDIA_TYPES, MEDIA_TYPE_META, pickRandom, type MediaType } from "@watchd/core";
import { Shuffle } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { startNow } from "@/actions/watchlist";
import { formatMinutesClient } from "@/app/(app)/watchlist/format";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/form";
import type { WatchlistItem } from "@/lib/dashboard";
import { TypeLabel } from "./media-card";

const TIME = [
  { key: "any", label: "Any length", max: Infinity },
  { key: "45", label: "Under 45 minutes", max: 45 },
  { key: "90", label: "Under 1.5 hours", max: 90 },
  { key: "150", label: "Under 2.5 hours", max: 150 },
  { key: "240", label: "Under 4 hours", max: 240 },
] as const;

/** Picks a random title from the watchlist that fits the chosen type, genre and time. */
export function PickForMe({ items }: { items: WatchlistItem[] }) {
  const [type, setType] = useState<MediaType | "any">("any");
  const [genre, setGenre] = useState("any");
  const [time, setTime] = useState<(typeof TIME)[number]["key"]>("any");
  const [pick, setPick] = useState<WatchlistItem | null | "none">(null);
  const [pending, start] = useTransition();
  const [started, setStarted] = useState(false);

  const types = MEDIA_TYPES.filter((t) => items.some((i) => i.type === t));
  const genres = [...new Set(items.filter((i) => type === "any" || i.type === type).flatMap((i) => i.genres))].sort();
  const max = TIME.find((t) => t.key === time)!.max;
  const pool = items.filter((i) => (type === "any" || i.type === type) && (genre === "any" || i.genres.includes(genre)) && (max === Infinity || (i.minutes != null && i.minutes <= max)));
  const roll = () => { setStarted(false); setPick(pickRandom(pool) ?? "none"); };

  return (
    <Dialog
      title="Pick something for me"
      description="A random title from your watchlist that fits the time you have."
      onOpenChange={(o) => !o && setPick(null)}
      trigger={<Button size="sm" variant="secondary" disabled={items.length === 0}><Shuffle aria-hidden /> Pick something for me</Button>}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Type" htmlFor="pick-type">
          <Select id="pick-type" value={type} onChange={(e) => { setType(e.target.value as MediaType | "any"); setGenre("any"); }}>
            <option value="any">Anything</option>
            {types.map((t) => <option key={t} value={t}>{MEDIA_TYPE_META[t].label}</option>)}
          </Select>
        </Field>
        <Field label="Genre" htmlFor="pick-genre">
          <Select id="pick-genre" value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="any">Any genre</option>
            {genres.map((g) => <option key={g} value={g}>{g}</option>)}
          </Select>
        </Field>
        <Field label="Time available" htmlFor="pick-time">
          <Select id="pick-time" value={time} onChange={(e) => setTime(e.target.value as typeof time)}>
            {TIME.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </Select>
        </Field>
      </div>
      <p className="mt-2 text-xs text-muted tabular-nums">{pool.length} of {items.length} titles match</p>

      <div aria-live="polite" className="mt-4">
        {pick === "none" ? (
          <p className="text-sm text-muted">Nothing on your watchlist fits. Try a longer time or another genre.</p>
        ) : pick ? (
          <div className="flex gap-4 rounded-xl bg-surface-raised p-3">
            <div className="w-20 shrink-0 overflow-hidden rounded-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {pick.posterUrl && <img src={pick.posterUrl} alt="" className="aspect-[2/3] w-full object-cover" />}
            </div>
            <div className="min-w-0 space-y-1">
              <p className="font-medium">{pick.title}</p>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                <TypeLabel type={pick.type} />
                {pick.year && <span className="tabular-nums">{pick.year}</span>}
                {pick.minutes != null && <span className="tabular-nums">{formatMinutesClient(pick.minutes)}</span>}
              </p>
              {pick.synopsis && <p className="line-clamp-3 text-sm text-muted">{pick.synopsis}</p>}
              <div className="flex gap-2 pt-1">
                <Button size="sm" disabled={pending || started} onClick={() => start(async () => { const r = await startNow(pick.entryId); setStarted(!r.error); })}>
                  {started ? "Started" : "Start now"}
                </Button>
                <Button size="sm" variant="ghost" asChild><Link href={pick.href}>View details</Link></Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex justify-end">
        <Button onClick={roll} disabled={pool.length === 0}><Shuffle aria-hidden /> {pick ? "Pick again" : "Pick"}</Button>
      </div>
    </Dialog>
  );
}
