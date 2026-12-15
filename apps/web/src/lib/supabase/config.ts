export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** False until Supabase credentials are added to .env.local. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);
