import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PROFILE_TABS, ProfileView, type ProfileTab } from "@/components/profile/profile-view";
import { getCurrentUser } from "@/lib/auth";
import type { Profile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { userToday } from "@/lib/today";

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username}` };
}

/** Public profile. Private profiles are invisible to others through RLS, so they 404. */
export default async function PublicProfilePage({ params, searchParams }: PageProps<"/u/[username]">) {
  const { username } = await params;
  if (!/^[a-z0-9_]{3,30}$/.test(username)) notFound();
  const db = await createClient();
  const { data } = await db.from("profiles").select("*").eq("username", username).maybeSingle();
  if (!data) notFound();
  const user = await getCurrentUser();
  const sp = await searchParams;
  const tab = PROFILE_TABS.includes(sp.tab as ProfileTab) ? (sp.tab as ProfileTab) : "overview";
  if (user?.id === data.id && sp.preview !== "1") redirect(`/profile?tab=${tab}`);
  return <ProfileView profile={data as Profile} isOwn={false} tab={tab} today={await userToday()} basePath={`/u/${username}`} />;
}
