import { MetadataError, searchMusic } from "@watchd/metadata";
import { NextResponse, type NextRequest } from "next/server";
import { metadataConfig } from "@/lib/metadata";

/** GET /api/music?q=radiohead&kind=artist — MusicBrainz search for profile favourites. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const kind = request.nextUrl.searchParams.get("kind");
  if (kind !== "song" && kind !== "album" && kind !== "artist") return NextResponse.json({ error: "Unknown kind" }, { status: 400 });
  if (q.length > 200) return NextResponse.json({ error: "Query too long" }, { status: 400 });
  try {
    const results = await searchMusic(q, kind, metadataConfig(60 * 60 * 24));
    return NextResponse.json({ results }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (e) {
    if (e instanceof MetadataError) return NextResponse.json({ error: "MusicBrainz is unavailable right now. You can add it by hand instead." }, { status: 502 });
    throw e;
  }
}
