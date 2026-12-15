import { getMediaDetails, isSource, MetadataError } from "@watchd/metadata";
import { NextResponse } from "next/server";
import { metadataConfig } from "@/lib/metadata";

/** GET /api/media/:source/:id — normalised metadata, for the mobile app. */
export async function GET(_: Request, ctx: RouteContext<"/api/media/[source]/[id]">) {
  const { source, id } = await ctx.params;
  if (!isSource(source)) return NextResponse.json({ error: "Unknown source" }, { status: 400 });
  try {
    const media = await getMediaDetails(source, decodeURIComponent(id), metadataConfig());
    return NextResponse.json({ media }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (e) {
    if (e instanceof MetadataError) {
      return NextResponse.json({ error: e.status === 404 ? "Not found" : "Metadata unavailable" }, { status: e.status === 404 ? 404 : 502 });
    }
    throw e;
  }
}
