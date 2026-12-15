"use client";

import { GOAL_METRICS, GOAL_METRIC_LABELS, MEDIA_TYPES, MEDIA_TYPE_META, type Goal } from "@watchd/core";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { deleteGoal, saveGoal } from "@/actions/goals";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action";

export function GoalForm({ goal, defaults, trigger }: { goal?: Goal; defaults?: { starts_on: string; ends_on: string }; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionResult, FormData>(async (prev, form) => {
    const r = await saveGoal(prev, form);
    if (r.ok) setOpen(false);
    return r;
  }, {});
  const [metric, setMetric] = useState(goal?.metric ?? "completed");
  return (
    <Dialog open={open} onOpenChange={setOpen} title={goal ? "Edit goal" : "New goal"} trigger={trigger ?? <Button><Plus aria-hidden /> New goal</Button>}>
      <form action={action} className="space-y-4">
        {goal && <input type="hidden" name="id" value={goal.id} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Measure" htmlFor="metric">
            <Select id="metric" name="metric" value={metric} onChange={(e) => setMetric(e.target.value as Goal["metric"])}>
              {GOAL_METRICS.map((m) => <option key={m} value={m}>{GOAL_METRIC_LABELS[m]}</option>)}
            </Select>
          </Field>
          <Field label="Media type" htmlFor="media_type">
            <Select id="media_type" name="media_type" defaultValue={goal?.mediaType ?? ""} disabled={metric === "backlog_reduction"}>
              <option value="">All types</option>
              {MEDIA_TYPES.map((t) => <option key={t} value={t}>{MEDIA_TYPE_META[t].plural}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={metric === "minutes" ? "Target (hours)" : "Target"} htmlFor="target">
          <Input id="target" name="target" type="number" min={1} required defaultValue={goal ? (goal.metric === "minutes" ? goal.target / 60 : goal.target) : 50} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Start date" htmlFor="starts_on"><Input id="starts_on" name="starts_on" type="date" required defaultValue={goal?.startsOn ?? defaults?.starts_on} /></Field>
          <Field label="Target date" htmlFor="ends_on"><Input id="ends_on" name="ends_on" type="date" required defaultValue={goal?.endsOn ?? defaults?.ends_on} /></Field>
        </div>
        <Field label="Name (optional)" htmlFor="title" hint="Leave blank for an automatic name like “Read 30 books”."><Input id="title" name="title" maxLength={120} defaultValue={goal?.title ?? ""} /></Field>
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save goal"}</Button></div>
      </form>
    </Dialog>
  );
}

export function GoalActions({ goal }: { goal: Goal }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex">
      <GoalForm goal={goal} trigger={<Button size="icon" variant="ghost" className="size-8" aria-label="Edit goal"><Pencil aria-hidden /></Button>} />
      <ConfirmButton size="icon" variant="ghost" className="size-8" aria-label="Delete goal" confirmLabel="Delete?" disabled={pending} onConfirm={() => start(async () => void (await deleteGoal(goal.id)))}><Trash2 aria-hidden /></ConfirmButton>
    </div>
  );
}
