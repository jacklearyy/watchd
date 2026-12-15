import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "./config";

/** Supabase client acting as the user behind a mobile app's `Authorization: Bearer` token. */
export async function clientFromBearer(authHeader: string | null) {
  const token = authHeader?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !supabaseUrl || !supabaseKey) return null;
  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data } = await supabase.auth.getUser(token);
  return data.user ? { supabase, user: data.user } : null;
}
