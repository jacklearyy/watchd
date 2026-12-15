import "server-only";
import { supabaseUrl } from "./supabase/config";
import { createClient } from "./supabase/server";

export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_path: string | null;
  banner_path: string | null;
  favourite_genres: string[];
  profile_visibility: "public" | "private";
  library_visibility: "public" | "private";
  reviews_visibility: "public" | "private";
  activity_visibility: "public" | "private";
  default_library_view: "grid" | "list" | "table";
  created_at: string;
};

export async function getOwnProfile(userId: string): Promise<Profile | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return (data as Profile) ?? null;
}

export function publicImageUrl(bucket: string, path: string | null) {
  return path ? `${supabaseUrl}/storage/v1/object/public/${bucket}/${path}` : null;
}
