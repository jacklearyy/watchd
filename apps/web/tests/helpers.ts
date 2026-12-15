import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Integration tests run against a local Supabase stack (`supabase start`).
 * They are skipped when SUPABASE_TEST_URL is not set, e.g. in CI without Docker.
 */
export const url = process.env.SUPABASE_TEST_URL ?? "";
export const anonKey = process.env.SUPABASE_TEST_PUBLISHABLE_KEY ?? "";
export const secretKey = process.env.SUPABASE_TEST_SECRET_KEY ?? "";
export const enabled = Boolean(url && anonKey && secretKey);

export function admin() {
  return createClient(url, secretKey, { auth: { persistSession: false } });
}

/** Create a confirmed user and return a client signed in as them. */
export async function newUser(): Promise<{ db: SupabaseClient; userId: string }> {
  const email = `test-${crypto.randomUUID()}@example.test`;
  const password = "correct-horse-battery-staple";
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const db = createClient(url, anonKey, { auth: { persistSession: false } });
  const { error: signInError } = await db.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { db, userId: data.user.id };
}

/** Create a manual media item owned by the user. */
export async function manualMedia(db: SupabaseClient, userId: string, fields: Record<string, unknown>) {
  const { data, error } = await db.from("media_items").insert({ is_manual: true, created_by: userId, ...fields }).select("id").single();
  if (error) throw error;
  await db.from("media_external_ids").insert({ media_id: data.id, source: "manual", external_id: data.id });
  return data.id as string;
}
