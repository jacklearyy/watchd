import { MEDIA_TYPE_META, computeStats, formatDate, statusLabel, storedToRating, type MediaType } from "@watchd/core";
import { Lock, User as UserIcon } from "lucide-react";
import Link from "next/link";
import { describeEvent } from "@/app/(app)/media/[source]/[id]/history";
import { MediaTile } from "@/components/media/media-tile";
import { Poster } from "@/components/media/poster";
import { RatingBadge } from "@/components/media/rating-input";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { LinkTabs } from "@/components/ui/tabs";
import { FAVOURITE_CATEGORIES, loadFavourites } from "@/lib/favourites";
import { mediaHref } from "@/lib/media-key";
import { publicImageUrl, type Profile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { fmt, formatMinutes, loadUserData } from "@/lib/user-data";

export const PROFILE_TABS = ["overview", "library", "diary", "reviews", "favourites", "statistics", "lists"] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

function Private({ what }: { what: string }) {
  return <p className="flex items-center gap-2 rounded-[var(--radius-card)] border border-dashed border-border p-6 text-sm text-muted"><Lock className="size-4" aria-hidden /> {what} is private.</p>;
}

/** Profile page shared by your own profile and public profiles. RLS decides what other people can read. */
export async function ProfileView({ profile, isOwn, tab, today, basePath }: { profile: Profile; isOwn: boolean; tab: ProfileTab; today: string; basePath: string }) {
  const db = await createClient();
  const [data, favs] = await Promise.all([loadUserData(profile.id), loadFavourites(profile.id)]);
  const df = profile.date_format ?? "d MMM yyyy";
  const canSee = {
    library: isOwn || profile.library_visibility === "public",
    activity: isOwn || profile.activity_visibility === "public",
    reviews: isOwn || profile.reviews_visibility === "public",
  };
  const banner = publicImageUrl("banners", profile.banner_path);
  const avatar = publicImageUrl("avatars", profile.avatar_path);
  const joined = formatDate(profile.created_at.slice(0, 10), df);
  const byId = new Map(data.entries.map((e) => [e.id, e]));
  const stats = computeStats({ entries: data.entries, events: data.events, reviews: data.reviews, range: { from: null, to: null }, today });
  const current = data.entries.filter((e) => e.status === "in_progress" || e.status === "repeating").slice(0, 6);
  const recent = data.events.filter((e) => e.kind === "movie_watch" || e.kind === "completion").slice(0, 6);

  const reviewsQuery = db
    .from("reviews")
    .select("id, rating, body, contains_spoilers, published_at, visibility, media:media_items!inner(id, title, poster_url, media_external_ids(source, external_id))")
    .eq("user_id", profile.id)
    .not("published_at", "is", null)
    .order("published_at", { ascending: false })
    .limit(tab === "reviews" ? 50 : 3);
  const { data: reviews } = canSee.reviews ? await reviewsQuery : { data: [] };
  const { data: lists } = tab === "lists" ? await db.from("lists").select("id, name, description, visibility, list_items(id)").eq("user_id", profile.id).order("updated_at", { ascending: false }) : { data: [] };

  const favShelves = (only?: boolean) =>
    FAVOURITE_CATEGORIES.filter((c) => (favs.get(c.key) ?? []).length > 0).map((c) => (
      <section key={c.key}>
        <SectionHeader title={c.label} />
        <ol className="grid grid-cols-5 gap-2 sm:gap-3">
          {(favs.get(c.key) ?? []).map((f) => (
            <li key={f.key} className="space-y-1">
              {f.href ? <Link href={f.href}><Poster src={f.imageUrl} alt={f.title} /></Link> : <Poster src={f.imageUrl} alt={f.title} className="aspect-square" />}
              <p className="line-clamp-1 text-xs">{f.title}</p>
              {only && f.subtitle && <p className="line-clamp-1 text-[11px] text-muted">{f.subtitle}</p>}
            </li>
          ))}
        </ol>
      </section>
    ));

  const reviewList = (reviews ?? []).map((r: any) => (
    <li key={r.id} className="flex gap-3">
      <Link href={mediaHref(r.media.media_external_ids, r.media.id)} className="w-14 shrink-0"><Poster src={r.media.poster_url} alt={r.media.title} /></Link>
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm"><Link href={mediaHref(r.media.media_external_ids, r.media.id)} className="font-medium hover:underline">{r.media.title}</Link><RatingBadge rating={r.rating != null ? storedToRating(r.rating) : null} /></p>
        <p className="text-xs text-muted">{formatDate(r.published_at.slice(0, 10), df)}{r.visibility === "private" ? " · private" : ""}</p>
        {r.body && <p className="mt-1 line-clamp-4 whitespace-pre-line text-sm">{r.contains_spoilers ? "Contains spoilers. Open the title to read it." : r.body}</p>}
      </div>
    </li>
  ));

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
        {isOwn ? (
          <div className="flex gap-2 pb-1">
            <Button asChild variant="secondary" size="sm"><Link href="/settings">Edit profile</Link></Button>
            {profile.profile_visibility === "public" && <Button asChild variant="ghost" size="sm"><Link href={`/u/${profile.username}?preview=1`}>View public profile</Link></Button>}
          </div>
        ) : null}
      </div>
      {profile.bio && <p className="mt-4 max-w-prose whitespace-pre-line px-4 text-sm">{profile.bio}</p>}
      {profile.favourite_genres.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2 px-4" aria-label="Favourite genres">
          {profile.favourite_genres.map((g) => <li key={g} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">{g}</li>)}
        </ul>
      )}
      {canSee.activity && (
        <dl className="mt-4 flex flex-wrap gap-6 px-4 text-sm">
          <div><dt className="text-xs text-muted">Completed</dt><dd className="font-semibold tabular-nums">{fmt(stats.consumption.uniqueCompleted)}</dd></div>
          <div><dt className="text-xs text-muted">Watch time</dt><dd className="font-semibold tabular-nums">{formatMinutes(stats.consumption.watchMinutes)}</dd></div>
          <div><dt className="text-xs text-muted">Episodes</dt><dd className="font-semibold tabular-nums">{fmt(stats.consumption.episodes)}</dd></div>
          <div><dt className="text-xs text-muted">Chapters</dt><dd className="font-semibold tabular-nums">{fmt(stats.consumption.chapters)}</dd></div>
          <div><dt className="text-xs text-muted">Pages</dt><dd className="font-semibold tabular-nums">{fmt(stats.consumption.pages)}</dd></div>
          <div><dt className="text-xs text-muted">Reviews</dt><dd className="font-semibold tabular-nums">{fmt(data.reviews.length)}</dd></div>
        </dl>
      )}

      <div className="mt-6">
        <LinkTabs label="Profile sections" current={tab} tabs={PROFILE_TABS.map((t) => ({ key: t, label: t[0]!.toUpperCase() + t.slice(1), href: `${basePath}?tab=${t}` }))} />
      </div>

      <div className="mt-6 space-y-8">
        {tab === "overview" && (
          <>
            {favShelves().slice(0, 8)}
            {favs.size === 0 && isOwn && <p className="text-sm text-muted">Pick your top five in each category on the <Link href="/favourites" className="text-accent hover:underline">Favourites</Link> page.</p>}
            {canSee.library ? (
              <section>
                <SectionHeader title="Currently watching and reading" />
                {current.length ? <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">{current.map((e) => <li key={e.id}><MediaTile href={e.href} title={e.title} posterUrl={e.posterUrl} subtitle={statusLabel(e.status, e.type)} /></li>)}</ul> : <p className="text-sm text-muted">Nothing in progress.</p>}
              </section>
            ) : null}
            {canSee.activity && (
              <section>
                <SectionHeader title="Recently completed" />
                {recent.length ? <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">{recent.map((e) => <li key={e.id}><MediaTile href={e.href} title={e.title} posterUrl={e.posterUrl} subtitle={formatDate(e.date, df)} /></li>)}</ul> : <p className="text-sm text-muted">Nothing completed yet.</p>}
              </section>
            )}
            {canSee.reviews && (reviews ?? []).length > 0 && (
              <section>
                <SectionHeader title="Recent reviews" action={<Link href={`${basePath}?tab=reviews`} className="text-xs text-accent hover:underline">All reviews</Link>} />
                <ul className="space-y-4">{reviewList}</ul>
              </section>
            )}
          </>
        )}
        {tab === "library" && (canSee.library ? (
          <section>
            {isOwn && <p className="mb-3 text-sm"><Link href="/library" className="text-accent hover:underline">Open My Library for filters and editing</Link></p>}
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {data.entries.slice(0, 60).map((e) => <li key={e.id}><MediaTile href={e.href} title={e.title} posterUrl={e.posterUrl} subtitle={`${statusLabel(e.status, e.type)} · ${MEDIA_TYPE_META[e.type as MediaType].label}`} /></li>)}
            </ul>
            {data.entries.length === 0 && <p className="text-sm text-muted">Nothing here yet.</p>}
          </section>
        ) : <Private what="This library" />)}
        {tab === "diary" && (canSee.activity ? (
          <ul className="space-y-2 text-sm">
            {data.events.slice(0, 50).map((e) => (
              <li key={e.id} className="flex gap-3">
                <span className="w-28 shrink-0 tabular-nums text-muted">{formatDate(e.date, df)}</span>
                <span><span className="text-muted">{describeEvent(e.kind, e.type, e.quantity, e.episode)}</span> <Link href={e.href} className="hover:underline">{e.title}</Link>{e.isRepeat ? <span className="text-xs text-accent"> · rewatch</span> : null}</span>
              </li>
            ))}
            {data.events.length === 0 && <li className="text-muted">No diary entries yet.</li>}
            {isOwn && <li><Link href="/diary" className="text-accent hover:underline">Open the full diary</Link></li>}
          </ul>
        ) : <Private what="This diary" />)}
        {tab === "reviews" && (canSee.reviews ? (reviews ?? []).length ? <ul className="space-y-5">{reviewList}</ul> : <p className="text-sm text-muted">No published reviews.</p> : <Private what="This user's reviews" />)}
        {tab === "favourites" && (favs.size ? <>{favShelves(true)}</> : <p className="text-sm text-muted">No favourites featured yet.</p>)}
        {tab === "statistics" && (canSee.activity ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard label="Titles completed" value={fmt(stats.consumption.uniqueCompleted)} />
              <StatCard label="Watch time" value={formatMinutes(stats.consumption.watchMinutes)} />
              <StatCard label="Average rating" value={stats.ratings.average?.toFixed(1) ?? "—"} />
              <StatCard label="Longest streak" value={`${stats.habits.longestStreak} days`} />
              {(["movie", "tv", "anime", "book", "manga"] as const).map((t) => <StatCard key={t} label={MEDIA_TYPE_META[t].plural} value={fmt(stats.consumption.byType[t])} />)}
            </div>
            {stats.preferences.genres.length > 0 && <p className="text-sm text-muted">Top genres: {stats.preferences.genres.slice(0, 5).map((g) => g.name).join(", ")}</p>}
            {isOwn && <Link href="/stats" className="text-sm text-accent hover:underline">Full statistics</Link>}
          </div>
        ) : <Private what="This user's activity" />)}
        {tab === "lists" && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {((lists ?? []) as any[]).map((l) => (
              <li key={l.id}><Link href={`/lists/${l.id}`} className="block rounded-[var(--radius-card)] border border-border bg-surface p-4 hover:border-accent/50"><p className="font-medium">{l.name}</p><p className="text-xs text-muted">{l.list_items.length} titles{l.visibility === "private" ? " · private" : ""}</p>{l.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{l.description}</p>}</Link></li>
            ))}
            {(lists ?? []).length === 0 && <li className="text-sm text-muted">No lists yet.</li>}
          </ul>
        )}
      </div>
      {byId.size === 0 && null}
    </div>
  );
}
