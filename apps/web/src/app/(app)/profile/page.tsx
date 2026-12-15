import { MEDIA_TYPE_META, statusLabel, type LibraryStatus, type MediaType } from "@watchd/core";
import { User as UserIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Poster } from "@/components/media/poster";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { getOwnProfile, publicImageUrl } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile" };

type Entry = {
  id: string;
  status: LibraryStatus;
  media: { type: MediaType; title: string; poster_url: string | null; media_external_ids: { source: string; external_id: string }[] };
};

const TABS = ["Overview", "Library", "Diary", "Reviews", "Favourites", "Statistics", "Lists"];

export default async function ProfilePage() {
  if (!isSupabaseConfigured) {
    return <EmptyState icon={UserIcon} title="Connect Supabase to create your profile" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  }
  const user = await requireUser("/profile");
  const profile = await getOwnProfile(user.id);
  if (!profile) return <EmptyState icon={UserIcon} title="Profile not found" description="Try signing out and in again." />;

  const supabase = await createClient();
  const select = "id, status, media:media_items!inner(type, title, poster_url, media_external_ids(source, external_id))";
  const [{ data: current }, { data: recent }] = await Promise.all([
    supabase.from("library_entries").select(select).in("status", ["in_progress", "repeating"]).order("updated_at", { ascending: false }).limit(6),
    supabase.from("library_entries").select(select).eq("status", "completed").order("completed_on", { ascending: false, nullsFirst: false }).limit(6),
  ]);

  const banner = publicImageUrl("banners", profile.banner_path);
  const avatar = publicImageUrl("avatars", profile.avatar_path);
  const joined = new Date(profile.created_at).toLocaleDateString("en-AU", { month: "long", year: "numeric" });

  const shelf = (title: string, rows: Entry[] | null, empty: string) => (
    <section>
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {rows && rows.length > 0 ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {rows.map((r) => {
            const ext = r.media.media_external_ids[0];
            return (
              <li key={r.id}>
                <Link href={ext ? `/media/${ext.source}/${encodeURIComponent(ext.external_id)}` : "#"} className="block space-y-1">
                  <Poster src={r.media.poster_url} alt={r.media.title} />
                  <p className="truncate text-xs text-muted">{statusLabel(r.status, r.media.type)} · {MEDIA_TYPE_META[r.media.type].label}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </section>
  );

  return (
    <div className="mx-auto max-w-5xl">
      <div className="h-40 overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface-raised md:h-52">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {banner && <img src={banner} alt="" className="size-full object-cover" />}
      </div>
      <div className="-mt-10 flex flex-wrap items-end gap-4 px-4">
        <div className="size-24 overflow-hidden rounded-full border-4 border-background bg-surface-raised">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {avatar ? <img src={avatar} alt="" className="size-full object-cover" /> : <UserIcon className="m-6 size-12 text-muted" aria-hidden />}
        </div>
        <div className="flex-1 pb-1">
          <h1 className="text-2xl font-semibold tracking-tight">{profile.display_name || profile.username}</h1>
          <p className="text-sm text-muted">@{profile.username} · Joined {joined}</p>
        </div>
        <Button asChild variant="secondary" size="sm"><Link href="/settings">Edit profile</Link></Button>
      </div>

      {profile.bio && <p className="mt-4 max-w-prose whitespace-pre-line px-4 text-sm">{profile.bio}</p>}
      {profile.favourite_genres.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2 px-4" aria-label="Favourite genres">
          {profile.favourite_genres.map((g) => <li key={g} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">{g}</li>)}
        </ul>
      )}

      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-border" aria-label="Profile sections">
        {TABS.map((t, i) => (
          <span key={t} aria-current={i === 0 ? "page" : undefined} title={i === 0 ? undefined : "Coming in a later phase"} className={i === 0 ? "border-b-2 border-accent px-3 py-2 text-sm font-medium" : "px-3 py-2 text-sm text-muted/60"}>
            {t}
          </span>
        ))}
      </nav>

      <div className="mt-6 space-y-8">
        {shelf("Currently watching and reading", current as unknown as Entry[], "Nothing in progress yet.")}
        {shelf("Recently completed", recent as unknown as Entry[], "Nothing completed yet.")}
        <p className="text-xs text-muted">Favourites, reviews and statistics appear here as they arrive in Phases 2 and 3.</p>
      </div>
    </div>
  );
}
