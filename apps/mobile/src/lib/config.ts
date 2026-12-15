export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  /** The deployed web app, which hosts the search and metadata API. */
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, ""),
};

export const isConfigured = Boolean(config.supabaseUrl && config.supabaseKey && config.apiUrl);
