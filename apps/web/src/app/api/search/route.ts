import { MEDIA_TYPES, isMediaType, type MediaType } from "@watchd/core";
import { MetadataError, searchMedia, type MediaSummary } from "@watchd/metadata";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { mediaHref } from "@/lib/media-key";
import { metadataConfig } from "@/lib/metadata";
import { createClient } from "@/lib/supabase/server";

function friendly(e: unknown) {
  if (e instanceof MetadataError) {
    if (e.status === 501) return "Movie and TV search needs a TMDB key. See README.md → Setup.";
    if (e.status === 401) return "TMDB rejected the key. Check TMDB_READ_TOKEN in your hosting settings, then redeploy.";
    return "The search service is unavailable. Try again shortly.";
  }
  return "Search failed.";
}

/** Titles in the signed-in user's own library (includes manual entries). */
async function searchLibrary(q: string) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return [];
  const db = await createClient();
  const { data } = await db
    .from("library_entries")
    .select("status, media:media_items!inner(id, type, title, release_year, poster_url, media_external_ids(source, external_id))")
    .eq("user_id", user.id)
    .ilike("media.title", `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`)
    .limit(12);
  return ((data ?? []) as any[]).map((r) => ({ title: r.media.title, type: r.media.type, year: r.media.release_year, posterUrl: r.media.poster_url, status: r.status, href: mediaHref(r.media.media_external_ids, r.media.id) }));
}

/**
 * GET /api/search?q=dune&type=book — used by the web app and the mobile app.
 * type=all searches every media type at once and your own library, grouped.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  const type = request.nextUrl.searchParams.get("type") ?? "movie";
  if (q.length > 200) return NextResponse.json({ error: "Query too long" }, { status: 400 });

  if (type === "all") {
    if (q.length < 2) return NextResponse.json({ library: [], groups: {} });
    const cfg = metadataConfig();
    const [library, ...settled] = await Promise.all([searchLibrary(q), ...MEDIA_TYPES.map((t) => searchMedia(q, t, cfg).then((r) => ({ ok: true as const, r }), (e) => ({ ok: false as const, e })))]);
    const groups: Partial<Record<MediaType, MediaSummary[]>> = {};
    const errors: Partial<Record<MediaType, string>> = {};
    MEDIA_TYPES.forEach((t, i) => {
      const s = settled[i]!;
      if (s.ok) groups[t] = s.r.slice(0, 6);
      else errors[t] = friendly(s.e);
    });
    return NextResponse.json({ library, groups, errors }, { headers: { "Cache-Control": "private, max-age=60" } });
  }

  if (!isMediaType(type)) return NextResponse.json({ error: "Unknown media type" }, { status: 400 });
  try {
    const results = await searchMedia(q, type, metadataConfig());
    return NextResponse.json({ results }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch (e) {
    if (e instanceof MetadataError) return NextResponse.json({ error: friendly(e) }, { status: e.status === 501 ? 501 : 502 });
    throw e;
  }
}
