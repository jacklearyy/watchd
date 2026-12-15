import { isMediaType } from "@watchd/core";
import { MetadataError, searchMedia } from "@watchd/metadata";
import { NextResponse, type NextRequest } from "next/server";
import { metadataConfig } from "@/lib/metadata";

/** GET /api/search?q=dune&type=book — used by the web app and the mobile app. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const type = request.nextUrl.searchParams.get("type") ?? "movie";
  if (!isMediaType(type)) return NextResponse.json({ error: "Unknown media type" }, { status: 400 });
  if (q.length > 200) return NextResponse.json({ error: "Query too long" }, { status: 400 });
  try {
    const results = await searchMedia(q, type, metadataConfig());
    return NextResponse.json({ results }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch (e) {
    if (e instanceof MetadataError) {
      const message = e.status === 501 ? "Movie and TV search needs a TMDB key. See README.md → Setup." : "The search service is unavailable. Try again shortly.";
      return NextResponse.json({ error: message }, { status: e.status === 501 ? 501 : 502 });
    }
    throw e;
  }
}
