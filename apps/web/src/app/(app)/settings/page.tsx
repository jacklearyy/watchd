import { Settings as SettingsIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  if (!isSupabaseConfigured) {
    return <EmptyState icon={SettingsIcon} title="Connect Supabase to manage settings" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  }
  const user = await requireUser("/settings");
  const profile = await getOwnProfile(user.id);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mb-6 text-sm text-muted">Import and export, notifications, accent colours and account deletion arrive in later phases.</p>
      {profile ? <SettingsForm profile={profile} /> : <p className="text-sm text-danger">Profile not found.</p>}
    </div>
  );
}
