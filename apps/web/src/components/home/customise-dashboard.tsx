"use client";

import { DASHBOARD_SECTIONS, DEFAULT_DASHBOARD_PREFS, MEDIA_TYPES, MEDIA_TYPE_META, type DashboardPrefs, type DashboardSection } from "@watchd/core";
import { ArrowDown, ArrowUp, GripVertical, SlidersHorizontal } from "lucide-react";
import { useState, useTransition } from "react";
import { saveDashboardPrefs } from "@/actions/dashboard";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Reorder, hide and tune the home dashboard. Saved to the account. */
export function CustomiseDashboard({ prefs }: { prefs: DashboardPrefs }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(prefs);
  const [dragging, setDragging] = useState<DashboardSection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const set = (patch: Partial<DashboardPrefs>) => setDraft((d) => ({ ...d, ...patch }));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= draft.order.length) return;
    const order = [...draft.order];
    const [it] = order.splice(from, 1);
    order.splice(to, 0, it!);
    set({ order });
  };
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const save = () =>
    start(async () => {
      const r = await saveDashboardPrefs(draft);
      if (r.error) setError(r.error);
      else setOpen(false);
    });

  return (
    <Dialog
      title="Customise home"
      description="Choose what appears on your home page and in what order."
      open={open}
      onOpenChange={(o) => { setOpen(o); if (o) { setDraft(prefs); setError(null); } }}
      trigger={<Button size="icon" variant="ghost" aria-label="Customise home" title="Customise home"><SlidersHorizontal aria-hidden /></Button>}
    >
      <div className="space-y-6">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Sections</legend>
          <p className="mb-2 text-xs text-muted">Drag to reorder, or use the arrows. Untick a section to hide it.</p>
          <ol className="space-y-1">
            {draft.order.map((key, i) => (
              <li
                key={key}
                draggable
                onDragStart={(e) => { setDragging(key); e.dataTransfer.effectAllowed = "move"; }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const from = draft.order.indexOf(dragging!); if (from >= 0 && from !== i) move(from, i); setDragging(null); }}
                onDragEnd={() => setDragging(null)}
                className={cn("flex h-10 items-center gap-2 rounded-lg bg-surface-raised px-2 text-sm", dragging === key && "opacity-50")}
              >
                <GripVertical className="size-4 shrink-0 cursor-grab text-muted" aria-hidden />
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <input type="checkbox" checked={!draft.hidden.includes(key)} onChange={() => set({ hidden: toggle(draft.hidden, key) })} className="size-4 accent-[var(--accent)]" />
                  <span className={cn("truncate", draft.hidden.includes(key) && "text-muted")}>{DASHBOARD_SECTIONS[key]}</span>
                </label>
                <button type="button" className="rounded p-1 text-muted hover:text-foreground disabled:opacity-30" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${DASHBOARD_SECTIONS[key]} up`}><ArrowUp className="size-4" /></button>
                <button type="button" className="rounded p-1 text-muted hover:text-foreground disabled:opacity-30" disabled={i === draft.order.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${DASHBOARD_SECTIONS[key]} down`}><ArrowDown className="size-4" /></button>
              </li>
            ))}
          </ol>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">Media to feature</legend>
          <p className="mb-2 text-xs text-muted">Recommendations, trending and the hero only show these. Leave all unticked to include everything.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {MEDIA_TYPES.map((t) => (
              <label key={t} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={draft.types.includes(t)} onChange={() => set({ types: toggle(draft.types, t) })} className="size-4 accent-[var(--accent)]" />
                {MEDIA_TYPE_META[t].plural}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">Layout</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {(["comfortable", "compact"] as const).map((d) => (
              <label key={d} className="flex items-center gap-2">
                <input type="radio" name="density" checked={draft.density === d} onChange={() => set({ density: d })} className="size-4 accent-[var(--accent)]" />
                {d === "comfortable" ? "Comfortable" : "Compact"}
              </label>
            ))}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={draft.autoRotate} onChange={(e) => set({ autoRotate: e.target.checked })} className="size-4 accent-[var(--accent)]" />
              Rotate the featured banner automatically
            </label>
          </div>
        </fieldset>

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" onClick={() => setDraft(DEFAULT_DASHBOARD_PREFS)}>Reset to default</Button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={pending}>{pending ? "Saving" : "Save"}</Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
