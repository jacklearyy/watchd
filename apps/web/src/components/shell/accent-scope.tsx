import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/** Applies the signed-in user's accent colour to everything inside the app shell. */
export async function AccentScope({ children }: { children: ReactNode }) {
  let accent = "amber";
  if (isSupabaseConfigured) {
    const user = await getCurrentUser();
    if (user) accent = (await getOwnProfile(user.id))?.accent_colour ?? "amber";
  }
  return (
    <div data-accent={accent} className="contents">
      {children}
    </div>
  );
}
