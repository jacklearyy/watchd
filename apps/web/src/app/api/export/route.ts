import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildBackup, diaryRows, libraryRows, reviewRows, statsSummary, toCsv } from "@/lib/export";
import { createClient } from "@/lib/supabase/server";
import { userToday } from "@/lib/today";

const SCOPES = ["library", "reviews", "diary", "stats", "all"] as const;
type Scope = (typeof SCOPES)[number];

/** GET /api/export?scope=library&format=csv — downloads the signed-in user's own data. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to export your data." }, { status: 401 });
  const scope = request.nextUrl.searchParams.get("scope") as Scope;
  const format = request.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";
  if (!SCOPES.includes(scope)) return NextResponse.json({ error: "Unknown export" }, { status: 400 });
  if (format === "csv" && (scope === "all" || scope === "stats")) return NextResponse.json({ error: "That export is JSON only" }, { status: 400 });

  const db = await createClient();
  const today = await userToday();
  let body: unknown;
  if (scope === "all") body = await buildBackup(db, user.id);
  else if (scope === "stats") body = await statsSummary(user.id, today);
  else body = await (scope === "library" ? libraryRows : scope === "reviews" ? reviewRows : diaryRows)(db, user.id);

  const name = scope === "all" ? `watchd-backup-${today}` : `watchd-${scope}-${today}`;
  const text = format === "csv" ? toCsv(body as Record<string, unknown>[]) : JSON.stringify(body, null, 2);
  return new NextResponse(text, {
    headers: {
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.${format}"`,
      "Cache-Control": "no-store",
    },
  });
}
