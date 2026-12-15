import { ListPlus, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Poster } from "@/components/media/poster";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { publicImageUrl } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lists" };

export default async function ListsPage() {
  const user = await requireUser("/lists");
  const db = await createClient();
  const { data } = await db
    .from("lists")
    .select("id, name, description, cover_path, visibility, is_ranked, is_demo, updated_at, list_items(position, media:media_items(poster_url, title))")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });
  const lists = (data ?? []) as any[];
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Lists" description="Unlimited custom lists. Mix movies, shows, anime, books and manga." actions={<Button asChild><Link href="/lists/new"><ListPlus aria-hidden /> New list</Link></Button>} />
      {lists.length === 0 ? (
        <EmptyState icon={ListPlus} title="No lists yet" description="Try “Top 10 Anime”, “Comfort Shows” or “Books to Read This Year”." action={<Button asChild><Link href="/lists/new">Create a list</Link></Button>} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lists.map((l) => {
            const items = [...l.list_items].sort((a: any, b: any) => a.position - b.position);
            const cover = publicImageUrl("list-covers", l.cover_path);
            return (
              <li key={l.id}>
                <Link href={`/lists/${l.id}`} className="group block space-y-3 rounded-[var(--radius-card)] border border-border bg-surface p-3 transition-colors hover:border-accent/50">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt="" className="aspect-[16/7] w-full rounded-lg object-cover" />
                  ) : (
                    <div className="flex aspect-[16/7] gap-1 overflow-hidden rounded-lg bg-surface-raised">
                      {items.slice(0, 5).map((it: any, i: number) => <div key={i} className="w-1/5 shrink-0"><Poster src={it.media?.poster_url ?? null} alt={it.media?.title ?? ""} className="rounded-none border-0" /></div>)}
                    </div>
                  )}
                  <div>
                    <p className="flex items-center gap-2 font-medium">{l.name} {l.visibility === "private" && <Lock className="size-3.5 text-muted" aria-label="Private" />} {l.is_demo && <DemoBadge />}</p>
                    <p className="text-xs text-muted">{items.length} {items.length === 1 ? "title" : "titles"}{l.is_ranked ? " · ranked" : ""}</p>
                    {l.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{l.description}</p>}
                  </div>
                  {l.is_ranked && <Badge tone="muted" className="sr-only">Ranked</Badge>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
