"use server";

import { normaliseDashboardPrefs, type DashboardPrefs } from "@watchd/core";
import { runAction } from "@/lib/action";

/** Save home dashboard layout and display preferences to the account. */
export async function saveDashboardPrefs(prefs: DashboardPrefs) {
  return runAction(async ({ db, user }) => {
    const { error } = await db.from("profiles").update({ dashboard_prefs: normaliseDashboardPrefs(prefs) }).eq("id", user.id);
    if (error) throw error;
  });
}
