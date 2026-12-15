"use client";

import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { addToList, deleteList, removeFromList, reorderList, setListItemNote } from "@/actions/lists";
import { Poster } from "@/components/media/poster";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ListForm } from "../list-form";

type Item = { id: string; note: string | null; title: string; posterUrl: string | null; href: string; meta: string };

export function ListEditor({ list, items, library, editable }: { list: { id: string; name: string; description: string | null; is_ranked: boolean; visibility: string }; items: Item[]; library: { mediaId: string; title: string; type: string }[]; editable: boolean }) {
  const [order, setOrder] = useOptimistic(items);
  const [pending, start] = useTransition();
  const [drag, setDrag] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);

  const run = (fn: () => Promise<{ error?: string }>) => start(async () => { setError(null); const r = await fn(); if (r.error) setError(r.error); });
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x!);
    run(async () => { setOrder(next); return reorderList(list.id, next.map((i) => i.id)); });
  };
  const onList = new Set(items.map((i) => i.title));
  const matches = library.filter((l) => !onList.has(l.title) && l.title.toLowerCase().includes(q.toLowerCase())).slice(0, 30);

  return (
    <div className="space-y-4">
      {editable && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setAdding(true)}><Plus aria-hidden /> Add titles</Button>
          <Button variant="secondary" onClick={() => setEditing(true)}><Pencil aria-hidden /> Edit details</Button>
          <ConfirmButton variant="ghost" className="text-danger" confirmLabel="Delete this list?" onConfirm={() => run(() => deleteList(list.id))}><Trash2 aria-hidden /> Delete list</ConfirmButton>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {order.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-border p-6 text-center text-sm text-muted">This list is empty.{editable && " Add titles from your library, or use “Add to list” on any title's page."}</p>
      ) : (
        <ol className={cn("space-y-2", pending && "opacity-80")}>
          {order.map((it, i) => (
            <li
              key={it.id}
              draggable={editable}
              onDragStart={() => setDrag(i)}
              onDragOver={(e) => editable && e.preventDefault()}
              onDrop={() => { if (drag != null && drag !== i) move(drag, i); setDrag(null); }}
              className={cn("flex items-center gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-2.5", drag === i && "opacity-40")}
            >
              {editable && <GripVertical className="size-4 shrink-0 cursor-grab text-muted" aria-hidden />}
              {list.is_ranked && <span className="w-7 text-center text-lg font-semibold tabular-nums text-accent">{i + 1}</span>}
              <Link href={it.href} className="w-12 shrink-0"><Poster src={it.posterUrl} alt={it.title} /></Link>
              <div className="min-w-0 flex-1">
                <Link href={it.href} className="font-medium hover:underline">{it.title}</Link>
                <p className="text-xs text-muted">{it.meta}</p>
                {noteFor === it.id ? (
                  <form className="mt-1 flex gap-1" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("note") ?? ""); run(() => setListItemNote(it.id, v)); setNoteFor(null); }}>
                    <Input name="note" defaultValue={it.note ?? ""} autoFocus maxLength={1000} className="h-8 text-xs" aria-label="Note" />
                    <Button size="sm" type="submit">Save</Button>
                  </form>
                ) : it.note ? (
                  <p className="mt-0.5 text-sm italic text-muted">{it.note}</p>
                ) : null}
              </div>
              {editable && (
                <div className="flex shrink-0">
                  <Button size="icon" variant="ghost" className="size-8" aria-label={`Note for ${it.title}`} onClick={() => setNoteFor(noteFor === it.id ? null : it.id)}><Pencil aria-hidden /></Button>
                  <Button size="icon" variant="ghost" className="size-8" aria-label={`Move ${it.title} up`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp aria-hidden /></Button>
                  <Button size="icon" variant="ghost" className="size-8" aria-label={`Move ${it.title} down`} disabled={i === order.length - 1} onClick={() => move(i, i + 1)}><ArrowDown aria-hidden /></Button>
                  <Button size="icon" variant="ghost" className="size-8" aria-label={`Remove ${it.title}`} onClick={() => run(() => removeFromList(it.id))}><X aria-hidden /></Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <Dialog open={editing} onOpenChange={setEditing} title="Edit list"><ListForm list={list} onDone={() => setEditing(false)} /></Dialog>
      <Dialog open={adding} onOpenChange={setAdding} title="Add titles" description="From your library. To add anything else, use “Add to list” on its page.">
        <div className="space-y-3">
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter your library" aria-label="Filter your library" />
          <ul className="max-h-[50dvh] divide-y divide-border overflow-y-auto">
            {matches.map((m) => (
              <li key={m.mediaId} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0 truncate">{m.title} <span className="text-xs text-muted">{m.type}</span></span>
                <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => addToList(list.id, { mediaId: m.mediaId }))}>Add</Button>
              </li>
            ))}
            {matches.length === 0 && <li className="py-2 text-sm text-muted">No matching titles.</li>}
          </ul>
        </div>
      </Dialog>
    </div>
  );
}
