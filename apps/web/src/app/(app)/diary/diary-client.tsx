"use client";

import { MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { addDiaryEntry, deleteDiaryEntry, updateDiaryEntry } from "@/actions/diary";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action";

/** Manual or backdated diary entry for anything in the library. */
export function AddDiaryEntry({ entries, today }: { entries: { id: string; title: string; type: MediaType }[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionResult, FormData>(async (prev, form) => {
    const r = await addDiaryEntry(prev, form);
    if (r.ok) setOpen(false);
    return r;
  }, {});
  const [entryId, setEntryId] = useState("");
  const selected = entries.find((e) => e.id === entryId);
  return (
    <Dialog open={open} onOpenChange={setOpen} title="Add a diary entry" description="Backdate a watch or add a note about something in your library." trigger={<Button><Plus aria-hidden /> Add entry</Button>}>
      {entries.length === 0 ? (
        <p className="text-sm text-muted">Add a title to your library first.</p>
      ) : (
        <form action={action} className="space-y-4">
          <Field label="Title" htmlFor="entryId">
            <Select id="entryId" name="entryId" required value={entryId} onChange={(e) => setEntryId(e.target.value)}>
              <option value="">Choose from your library…</option>
              {[...entries].sort((a, b) => a.title.localeCompare(b.title)).map((e) => <option key={e.id} value={e.id}>{e.title} ({MEDIA_TYPE_META[e.type].label})</option>)}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date" htmlFor="date"><Input id="date" name="date" type="date" max={today} defaultValue={today} required /></Field>
            <Field label="Entry type" htmlFor="kind">
              <Select id="kind" name="kind" defaultValue="viewing">
                {selected?.type === "movie" && <option value="viewing">Watched it (counts as a viewing)</option>}
                <option value="note">Diary note</option>
              </Select>
            </Field>
          </div>
          <Field label="Time spent (minutes)" htmlFor="minutes" hint="Optional. Notes with time count towards reading time for books and manga."><Input id="minutes" name="minutes" type="number" min={0} /></Field>
          <Field label="Note" htmlFor="note"><Textarea id="note" name="note" rows={3} maxLength={1000} /></Field>
          <p className="text-xs text-muted">Episodes, chapters and pages are logged from the title&apos;s page so progress stays accurate.</p>
          {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
          <div className="flex justify-end"><Button type="submit" disabled={pending || !entryId}>{pending ? "Saving…" : "Add to diary"}</Button></div>
        </form>
      )}
    </Dialog>
  );
}

export function DiaryEntryActions({ id, date, note, minutes, today, title }: { id: string; date: string; note: string | null; minutes: number | null; today: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex shrink-0">
      <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit diary entry for ${title}`} onClick={() => setOpen(true)}><Pencil aria-hidden /></Button>
      <ConfirmButton size="icon" variant="ghost" className="size-8" aria-label={`Delete diary entry for ${title}`} confirmLabel="Delete?" onConfirm={() => start(async () => { const r = await deleteDiaryEntry(id); if (r.error) setError(r.error); })} disabled={pending}>
        <Trash2 aria-hidden />
      </ConfirmButton>
      <Dialog open={open} onOpenChange={setOpen} title="Edit diary entry" description={title}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); start(async () => { const r = await updateDiaryEntry(id, f); if (r.error) setError(r.error); else setOpen(false); }); }}>
          <Field label="Date" htmlFor={`d-${id}`}><Input id={`d-${id}`} name="date" type="date" max={today} defaultValue={date} required /></Field>
          <Field label="Minutes" htmlFor={`m-${id}`} hint="Change this to correct the time counted for this entry."><Input id={`m-${id}`} name="minutes" type="number" min={0} defaultValue={minutes ?? ""} /></Field>
          <Field label="Note" htmlFor={`n-${id}`}><Textarea id={`n-${id}`} name="note" rows={3} defaultValue={note ?? ""} /></Field>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end"><Button type="submit" disabled={pending}>Save</Button></div>
        </form>
      </Dialog>
      {error && !open && <span role="alert" className="sr-only">{error}</span>}
    </div>
  );
}
