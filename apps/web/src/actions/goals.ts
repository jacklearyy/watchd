"use server";

import { GOAL_METRICS, MEDIA_TYPES } from "@watchd/core";
import { z } from "zod";
import { runAction, UserError, type ActionResult } from "@/lib/action";

const schema = z.object({
  title: z.string().max(120).optional(),
  metric: z.enum(GOAL_METRICS),
  media_type: z.union([z.literal(""), z.enum(MEDIA_TYPES)]).optional(),
  target: z.coerce.number().int().min(1, "Set a target of at least 1.").max(10_000_000),
  starts_on: z.iso.date(),
  ends_on: z.iso.date(),
});

export async function saveGoal(_: ActionResult, form: FormData): Promise<ActionResult> {
  return runAction(async ({ db, user }) => {
    const p = schema.safeParse(Object.fromEntries(form));
    if (!p.success) throw new UserError(p.error.issues[0]?.message ?? "Check the goal.");
    const g = p.data;
    if (g.ends_on < g.starts_on) throw new UserError("The target date must be after the start date.");
    const goalId = form.get("id");
    // Minutes goals are entered in hours.
    const target = g.metric === "minutes" ? g.target * 60 : g.target;
    const row = { title: g.title?.trim() || null, metric: g.metric, media_type: g.media_type || null, target, starts_on: g.starts_on, ends_on: g.ends_on };
    if (typeof goalId === "string" && goalId) {
      const { error } = await db.from("goals").update(row).eq("id", z.uuid().parse(goalId));
      if (error) throw new UserError(error.message);
    } else {
      let baseline: number | null = null;
      if (g.metric === "backlog_reduction") {
        const { count } = await db.from("library_entries").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "planned");
        baseline = count ?? 0;
      }
      const { error } = await db.from("goals").insert({ ...row, user_id: user.id, baseline });
      if (error) throw new UserError(error.message);
    }
  });
}

export async function deleteGoal(goalId: string): Promise<ActionResult> {
  return runAction(async ({ db }) => {
    const { error } = await db.from("goals").delete().eq("id", z.uuid().parse(goalId));
    if (error) throw new UserError(error.message);
  });
}
