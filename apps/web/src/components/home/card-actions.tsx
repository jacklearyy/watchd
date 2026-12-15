"use client";

import { PRIORITIES, PRIORITY_LABELS, type Priority } from "@watchd/core";
import { Check, Play, Plus, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { addToLibrary, quickIncrement, removeEntry } from "@/actions/library";
import { setPriority, startNow } from "@/actions/watchlist";
import { CardAction } from "./media-card";

export function IncrementAction({ entryId, amount, label, disabled }: { entryId: string; amount: number; label: string; disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <CardAction label={label} disabled={pending || disabled} onClick={() => start(async () => void (await quickIncrement(entryId, amount)))}>
      <Plus aria-hidden />
    </CardAction>
  );
}

export function StartAction({ entryId, label }: { entryId: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <CardAction label={label} disabled={pending} onClick={() => start(async () => void (await startNow(entryId)))}>
      <Play aria-hidden />
    </CardAction>
  );
}

/** Two taps to remove, so a stray tap on a touch screen can't delete anything. */
export function RemoveAction({ entryId, title }: { entryId: string; title: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  if (asking)
    return (
      <>
        <CardAction label={`Confirm removing ${title}`} disabled={pending} onClick={() => start(async () => void (await removeEntry(entryId)))}>
          <Check aria-hidden />
        </CardAction>
        <CardAction label="Keep it" onClick={() => setAsking(false)}>
          <X aria-hidden />
        </CardAction>
      </>
    );
  return (
    <CardAction label={`Remove ${title} from watchlist`} onClick={() => setAsking(true)}>
      <Trash2 aria-hidden />
    </CardAction>
  );
}

export function AddAction({ source, externalId, title }: { source: string; externalId: string; title: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<"idle" | "added" | "error">("idle");
  return (
    <CardAction
      label={state === "added" ? `${title} is on your watchlist` : state === "error" ? `Couldn't add ${title}, try again` : `Add ${title} to watchlist`}
      disabled={pending || state === "added"}
      onClick={() => start(async () => setState((await addToLibrary(source, externalId, "planned")).error ? "error" : "added"))}
    >
      {state === "added" ? <Check aria-hidden /> : <Plus aria-hidden />}
    </CardAction>
  );
}

export function PrioritySelect({ entryId, value, title }: { entryId: string; value: Priority | null; title: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label={`Priority for ${title}`}
      value={value ?? ""}
      disabled={pending}
      onChange={(e) => start(async () => void (await setPriority(entryId, e.target.value || null)))}
      className="-ml-1 max-w-full cursor-pointer rounded bg-transparent py-0.5 pl-1 pr-0 text-xs text-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <option value="">No priority</option>
      {PRIORITIES.map((p) => (
        <option key={p} value={p}>
          {PRIORITY_LABELS[p]} priority
        </option>
      ))}
    </select>
  );
}
