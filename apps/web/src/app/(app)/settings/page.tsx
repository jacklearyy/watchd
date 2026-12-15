import { Settings as SettingsIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { hasSampleData } from "@/lib/sample-data";
import { createClient } from "@/lib/supabase/server";
import { AccountCard, ImportExportCard, SampleDataCard } from "./data-settings";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  if (!isSupabaseConfigured) {
    return <EmptyState icon={SettingsIcon} title="Connect Supabase to manage settings" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  }
  const user = await requireUser("/settings");
  const profile = await getOwnProfile(user.id);
  const hasSample = await hasSampleData(await createClient(), user.id);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mb-6 text-sm text-muted">Your profile, display preferences, data and account.</p>
      {profile ? <SettingsForm profile={profile} /> : <p className="text-sm text-danger">Profile not found.</p>}
      <div className="mt-6 space-y-6">
        <ImportExportCard />
        <SampleDataCard hasSample={hasSample} />
        {profile && <AccountCard email={user.email ?? ""} username={profile.username} />}
      </div>
    </div>
  );
}
