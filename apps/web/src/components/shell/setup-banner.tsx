import { isSupabaseConfigured } from "@/lib/supabase/config";

export function SetupBanner() {
  if (isSupabaseConfigured) return null;
  return (
    <div role="status" className="mx-auto mb-6 max-w-5xl rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
      <strong className="font-medium">Supabase isn&apos;t connected yet.</strong>{" "}
      Sign-in and saving to your library are off until you add your Supabase keys to{" "}
      <code className="font-mono text-xs">apps/web/.env.local</code>. See README.md → Setup.
    </div>
  );
}
