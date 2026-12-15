"use client";

import { useActionState } from "react";
import { saveList } from "@/actions/lists";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action";

export function ListForm({ list, onDone }: { list?: { id: string; name: string; description: string | null; is_ranked: boolean; visibility: string }; onDone?: () => void }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(async (prev, form) => {
    const r = await saveList(prev, form);
    if (r.ok) onDone?.();
    return r;
  }, {});
  return (
    <form action={action} className="space-y-4">
      {list && <input type="hidden" name="id" value={list.id} />}
      <Field label="Name" htmlFor="name"><Input id="name" name="name" required maxLength={120} defaultValue={list?.name} placeholder="Favourite Horror Movies" /></Field>
      <Field label="Description" htmlFor="description"><Textarea id="description" name="description" rows={3} maxLength={2000} defaultValue={list?.description ?? ""} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Visibility" htmlFor="visibility">
          <Select id="visibility" name="visibility" defaultValue={list?.visibility ?? "public"}><option value="public">Public</option><option value="private">Private</option></Select>
        </Field>
        <Field label="Cover image" htmlFor="cover" hint="Optional. JPEG, PNG or WebP up to 5 MB."><Input id="cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp" className="py-1.5" /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_ranked" defaultChecked={list?.is_ranked} className="size-4 accent-[var(--accent)]" /> Ranked list (show numbers)</label>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending ? "Saving…" : list ? "Save list" : "Create list"}</Button></div>
    </form>
  );
}
