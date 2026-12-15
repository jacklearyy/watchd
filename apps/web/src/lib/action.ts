import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { createClient } from "./supabase/server";
import { userToday } from "./today";
import { TrackingError } from "./tracking";

export type ActionResult<T = unknown> = { ok?: boolean; error?: string; data?: T };

export interface ActionContext {
  db: SupabaseClient;
  user: User;
  today: string;
}

/**
 * Run a server action as the signed-in user. Errors become friendly messages
 * and every page is revalidated so totals and statistics stay in step.
 */
export async function runAction<T>(fn: (ctx: ActionContext) => Promise<T | void>): Promise<ActionResult<T>> {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in again." };
  try {
    const db = await createClient();
    const data = await fn({ db, user, today: await userToday() });
    revalidatePath("/", "layout");
    return { ok: true, data: data ?? undefined };
  } catch (e) {
    if (e instanceof TrackingError || e instanceof UserError) return { error: e.message };
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect() and notFound()
    console.error(e);
    return { error: "Something went wrong saving that. Please try again." };
  }
}

/** An error whose message is safe to show the user. */
export class UserError extends Error {}

export function isoDateOr(value: FormDataEntryValue | null | undefined, fallback: string): string {
  const s = typeof value === "string" ? value.trim() : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : fallback;
}
