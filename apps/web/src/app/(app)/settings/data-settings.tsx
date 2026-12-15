"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { Download, FlaskConical, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Input, Label } from "@/components/ui/input";
import { changeEmail, changePassword, deleteAccount, loadSample, removeSample, restoreBackup } from "@/actions/data";
import type { ActionResult } from "@/lib/action";

const EXPORTS = [
  { scope: "library", label: "Library", formats: ["csv", "json"] },
  { scope: "diary", label: "Diary", formats: ["csv", "json"] },
  { scope: "reviews", label: "Reviews", formats: ["csv", "json"] },
  { scope: "stats", label: "Statistics summary", formats: ["json"] },
] as const;

function Status({ state }: { state: ActionResult<any> | undefined }) {
  if (!state || (!state.error && !state.ok)) return null;
  return (
    <p role="status" aria-live="polite" className={state.error ? "text-sm text-danger" : "text-sm text-muted"}>
      {state.error ?? state.data?.message ?? "Done"}
    </p>
  );
}

export function SampleDataCard({ hasSample }: { hasSample: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult>();
  return (
    <Card className="space-y-3 p-5">
      <h2 className="flex items-center gap-2 font-semibold"><FlaskConical className="size-4 text-accent" aria-hidden /> Sample data</h2>
      <p className="text-sm text-muted">
        Load a set of fictional titles with history, reviews, a list and a goal to explore Watchd. Sample items carry a “Sample” badge and can be
        removed in one step without touching anything you added yourself.
      </p>
      <div className="flex flex-wrap gap-2">
        {hasSample ? (
          <ConfirmButton variant="secondary" disabled={pending} onConfirm={() => start(async () => setResult(await removeSample()))}>
            Remove sample data
          </ConfirmButton>
        ) : (
          <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => setResult(await loadSample()))}>
            {pending ? "Loading…" : "Load sample data"}
          </Button>
        )}
      </div>
      <Status state={result} />
    </Card>
  );
}

export function ImportExportCard() {
  const [state, action, pending] = useActionState(restoreBackup, {});
  return (
    <Card id="data" className="scroll-mt-20 space-y-5 p-5">
      <div className="space-y-2">
        <h2 className="font-semibold">Import</h2>
        <p className="text-sm text-muted">Bring in your history from Letterboxd, MyAnimeList, AniList, Goodreads or any CSV. You&apos;ll see a preview before anything is saved.</p>
        <Button asChild variant="secondary" size="sm">
          <Link href="/import"><Upload aria-hidden /> Import from another service</Link>
        </Button>
      </div>

      <div className="space-y-2 border-t border-border pt-4">
        <h2 className="font-semibold">Export</h2>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {EXPORTS.map((e) => (
            <li key={e.scope} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span>{e.label}</span>
              <span className="flex gap-2">
                {e.formats.map((f) => (
                  <a key={f} href={`/api/export?scope=${e.scope}&format=${f}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-surface-raised" download>
                    <Download className="size-3" aria-hidden /> {f.toUpperCase()}
                  </a>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2 border-t border-border pt-4">
        <h2 className="font-semibold">Backup and restore</h2>
        <p className="text-sm text-muted">
          A full backup contains your library, viewing and reading history, reviews, lists, favourites and goals. Restoring merges it into this
          account: titles you already track keep their current data and nothing is overwritten.
        </p>
        <Button asChild size="sm">
          <a href="/api/export?scope=all&format=json" download><Download aria-hidden /> Download full backup</a>
        </Button>
        <form action={action} className="flex flex-wrap items-end gap-2 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="backup">Restore from backup</Label>
            <Input id="backup" name="backup" type="file" accept="application/json,.json" required className="h-auto py-1.5" />
          </div>
          <Button type="submit" variant="secondary" size="sm" disabled={pending}>{pending ? "Restoring…" : "Restore"}</Button>
        </form>
        {state.error ? (
          <p role="status" className="text-sm text-danger">{state.error}</p>
        ) : state.ok && state.data ? (
          <p role="status" className="text-sm text-muted">
            Restored {state.data.entries} titles and {state.data.lists} lists. {state.data.skipped > 0 && `${state.data.skipped} titles were already in your library and were left as they are.`}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

export function AccountCard({ email, username }: { email: string; username: string }) {
  const [emailState, emailAction, emailPending] = useActionState(changeEmail, {});
  const [pwState, pwAction, pwPending] = useActionState(changePassword, {});
  const [delState, delAction, delPending] = useActionState(deleteAccount, {});
  const [confirm, setConfirm] = useState("");
  return (
    <Card id="account" className="scroll-mt-20 space-y-5 p-5">
      <h2 className="font-semibold">Account</h2>
      <form action={emailAction} className="flex flex-wrap items-end gap-2">
        <div className="min-w-60 flex-1 space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" defaultValue={email} required autoComplete="email" />
        </div>
        <Button type="submit" variant="secondary" size="sm" disabled={emailPending}>Change email</Button>
      </form>
      <Status state={emailState} />
      <form action={pwAction} className="flex flex-wrap items-end gap-2">
        <div className="min-w-44 flex-1 space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <Input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
        </div>
        <div className="min-w-44 flex-1 space-y-1.5">
          <Label htmlFor="confirm_password">Confirm password</Label>
          <Input id="confirm_password" name="confirm_password" type="password" minLength={8} required autoComplete="new-password" />
        </div>
        <Button type="submit" variant="secondary" size="sm" disabled={pwPending}>Change password</Button>
      </form>
      <Status state={pwState} />

      <form action={delAction} className="space-y-2 rounded-lg border border-danger/40 p-4">
        <h3 className="text-sm font-semibold text-danger">Delete account</h3>
        <p className="text-sm text-muted">
          This permanently deletes your profile, library, history, reviews, lists, goals and uploaded images. Download a backup first if you might
          want them later. Type <strong className="text-foreground">{username}</strong> to confirm.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <Input name="confirm" aria-label="Type your username to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="max-w-60" autoComplete="off" />
          <Button type="submit" variant="danger" size="sm" disabled={delPending || confirm !== username}>
            {delPending ? "Deleting…" : "Delete my account"}
          </Button>
        </div>
        <Status state={delState} />
      </form>
    </Card>
  );
}
