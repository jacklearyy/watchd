"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { error?: string; ok?: boolean };

const vis = z.enum(["public", "private"]);
const schema = z.object({
  username: z.string().regex(/^[a-z0-9_]{3,30}$/, "Username must be 3–30 lowercase letters, numbers or underscores."),
  display_name: z.string().max(60).optional().default(""),
  bio: z.string().max(1000, "Bio must be 1,000 characters or fewer.").optional().default(""),
  favourite_genres: z.string().max(400).optional().default(""),
  profile_visibility: vis,
  library_visibility: vis,
  reviews_visibility: vis,
  activity_visibility: vis,
  default_library_view: z.enum(["grid", "list", "table"]),
  accent_colour: z.enum(["amber", "rose", "emerald", "sky", "violet", "lime"]).default("amber"),
  date_format: z.enum(["d MMM yyyy", "dd/MM/yyyy", "yyyy-MM-dd", "MMM d, yyyy"]).default("d MMM yyyy"),
  time_format: z.enum(["12h", "24h"]).default("12h"),
  week_starts_on: z.coerce.number().pipe(z.union([z.literal(0), z.literal(1)])).default(1),
});

const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

async function uploadImage(bucket: "avatars" | "banners", userId: string, file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0) return undefined;
  if (file.size > MAX_IMAGE) throw new Error("Images must be 5 MB or smaller.");
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("Images must be JPEG, PNG, WebP or GIF.");
  const ext = file.type.split("/")[1];
  const path = `${userId}/${bucket}-${Date.now()}.${ext}`;
  const supabase = await createClient();
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}

export async function saveSettings(_: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in again to save your settings." };
  const parsed = schema.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { favourite_genres, ...rest } = parsed.data;
  const notification_prefs = {
    releases: form.get("notify_releases") === "on",
    goals: form.get("notify_goals") === "on",
    weekly_summary: form.get("notify_weekly_summary") === "on",
  };

  try {
    const avatar_path = await uploadImage("avatars", user.id, form.get("avatar"));
    const banner_path = await uploadImage("banners", user.id, form.get("banner"));
    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        ...rest,
        notification_prefs,
        display_name: rest.display_name || null,
        bio: rest.bio || null,
        favourite_genres: favourite_genres.split(",").map((g) => g.trim()).filter(Boolean).slice(0, 12),
        ...(avatar_path && { avatar_path }),
        ...(banner_path && { banner_path }),
      })
      .eq("id", user.id);
    if (error) return { error: error.code === "23505" ? "That username is taken." : error.message };
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
