import { LIBRARY_STATUSES } from "@watchd/core";
import { isSource } from "@watchd/metadata";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { saveLibraryEntry } from "@/lib/library";
import { clientFromBearer } from "@/lib/supabase/bearer";

const body = z.object({
  source: z.string().refine(isSource),
  externalId: z.string().min(1).max(100),
  status: z.enum(LIBRARY_STATUSES),
});

/** POST /api/library — add or update a library entry for the mobile app (Bearer auth). */
export async function POST(request: NextRequest) {
  const auth = await clientFromBearer(request.headers.get("authorization"));
  if (!auth) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const { source, externalId, status } = parsed.data;
    const { error } = await saveLibraryEntry(auth.supabase, auth.user.id, source as never, externalId, status);
    if (error) return NextResponse.json({ error }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Couldn't save right now" }, { status: 502 });
  }
}
