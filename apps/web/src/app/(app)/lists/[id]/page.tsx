import { MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { DemoBadge } from "@/components/ui/badge";
import { getCurrentUser } from "@/lib/auth";
import { mediaHref } from "@/lib/media-key";
import { publicImageUrl } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { ListEditor } from "./list-editor";

export const metadata: Metadata = { title: "List" };

export default async function ListPage({ params }: PageProps<"/lists/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await getCurrentUser();
  const db = await createClient();
  const { data: list } = await db
    .from("lists")
    .select("*, list_items(id, position, note, media:media_items(id, type, title, poster_url, release_year, media_external_ids(source, external_id)))")
    .eq("id", id)
    .maybeSingle();
  if (!list) notFound();
  const own = user?.id === list.user_id;
  const owner = own ? null : (await db.from("profiles").select("username").eq("id", list.user_id).maybeSingle()).data;
  const items = [...(list.list_items as any[])]
    .sort((a, b) => a.position - b.position)
    .map((i) => ({ id: i.id, note: i.note, title: i.media.title, posterUrl: i.media.poster_url, href: mediaHref(i.media.media_external_ids, i.media.id), meta: `${MEDIA_TYPE_META[i.media.type as MediaType].label}${i.media.release_year ? ` · ${i.media.release_year}` : ""}` }));
  let library: { mediaId: string; title: string; type: string }[] = [];
  if (own) {
    const { data } = await db.from("library_entries").select("media:media_items!inner(id, title, type)").eq("user_id", user!.id).limit(2000);
    library = ((data ?? []) as any[]).map((r) => ({ mediaId: r.media.id, title: r.media.title, type: MEDIA_TYPE_META[r.media.type as MediaType].label }));
  }
  const cover = publicImageUrl("list-covers", list.cover_path);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover} alt="" className="aspect-[16/5] w-full rounded-[var(--radius-card)] border border-border object-cover" />
      )}
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">{list.name} {list.visibility === "private" && <Lock className="size-4 text-muted" aria-label="Private" />} {list.is_demo && <DemoBadge />}</h1>
        <p className="text-sm text-muted">{items.length} {items.length === 1 ? "title" : "titles"}{list.is_ranked ? " · ranked" : ""}{owner ? ` · by @${owner.username}` : ""}</p>
        {list.description && <p className="mt-2 max-w-prose whitespace-pre-line text-sm">{list.description}</p>}
      </header>
      <ListEditor list={{ id: list.id, name: list.name, description: list.description, is_ranked: list.is_ranked, visibility: list.visibility }} items={items} library={library} editable={own} />
    </div>
  );
}
