import { DISCOVER_SECTIONS, getDiscoverSection, type DiscoverSection } from "@watchd/metadata";
import { NextResponse, type NextRequest } from "next/server";
import { metadataConfig } from "@/lib/metadata";

/** GET /api/discover?section=anime — one Discover row, cached upstream for six hours. */
export async function GET(request: NextRequest) {
  const section = request.nextUrl.searchParams.get("section") as DiscoverSection;
  if (!(section in DISCOVER_SECTIONS)) return NextResponse.json({ error: "Unknown section" }, { status: 400 });
  const results = await getDiscoverSection(section, metadataConfig(60 * 60 * 6)).catch(() => []);
  return NextResponse.json({ results }, { headers: { "Cache-Control": "public, max-age=900" } });
}
