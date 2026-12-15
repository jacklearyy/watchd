import { User as UserIcon } from "lucide-react";
import type { Metadata } from "next";
import { PROFILE_TABS, ProfileView, type ProfileTab } from "@/components/profile/profile-view";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { getOwnProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { userToday } from "@/lib/today";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  if (!isSupabaseConfigured) return <EmptyState icon={UserIcon} title="Connect Supabase to create your profile" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  const user = await requireUser("/profile");
  const profile = await getOwnProfile(user.id);
  if (!profile) return <EmptyState icon={UserIcon} title="Profile not found" description="Try signing out and in again." />;
  const sp = await searchParams;
  const tab = PROFILE_TABS.includes(sp.tab as ProfileTab) ? (sp.tab as ProfileTab) : "overview";
  return <ProfileView profile={profile} isOwn tab={tab} today={await userToday()} basePath="/profile" />;
}
