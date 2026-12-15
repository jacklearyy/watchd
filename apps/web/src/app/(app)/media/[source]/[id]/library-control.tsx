"use client";

import { LIBRARY_STATUSES, statusLabel, type LibraryStatus, type MediaType } from "@watchd/core";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { saveToLibrary, type LibraryActionState } from "../../actions";

export function LibraryControl(props: {
  source: string;
  externalId: string;
  type: MediaType;
  current: LibraryStatus | null;
  currentLabel: string | null;
  signedIn: boolean;
}) {
  const [state, action, pending] = useActionState<LibraryActionState, FormData>(saveToLibrary, {});

  if (!props.signedIn) {
    return (
      <Button asChild>
        <Link href="/login">Sign in to track this</Link>
      </Button>
    );
  }

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="source" value={props.source} />
      <input type="hidden" name="externalId" value={props.externalId} />
      <label htmlFor="status" className="sr-only">Status</label>
      <select
        id="status"
        name="status"
        defaultValue={props.current ?? "planned"}
        className="h-9 rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {LIBRARY_STATUSES.map((s) => (
          <option key={s} value={s}>{statusLabel(s, props.type)}</option>
        ))}
      </select>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : props.current ? "Update" : "Add to library"}
      </Button>
      <span role="status" className="text-sm">
        {state.error ? <span className="text-danger">{state.error}</span> : state.ok ? <span className="text-muted">Saved</span> : props.currentLabel ? <span className="text-muted">In your library: {props.currentLabel}</span> : null}
      </span>
    </form>
  );
}
