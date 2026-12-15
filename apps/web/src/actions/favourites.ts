"use server";

import { isSource, type Source } from "@watchd/metadata";
import { z } from "zod";
import { runAction, UserError, type ActionResult } from "@/lib/action";
import { resolveMediaId } from "@/lib/library";

const CATEGORIES = ["movie", "tv", "anime", "book", "manga", "song", "album", "artist"] as const;
const music = z.object({
  mbid: z.string().max(64),
  title: z.string().min(1).max(300),
  artist: z.string().max(300).nullable(),
  year: z.number().int().nullable(),
  coverUrl: z.string().max(500).nullable(),
});
const item = z.union([
  z.object({ mediaId: z.uuid() }),
  z.object({ source: z.string(), externalId: z.string().max(100) }),
  z.object({ music }),
]);

/**
 * Replace a category's featured favourites (top five, in order). Each item is
 * a stored media id, a source address to fetch, or a MusicBrainz music item.
 */
export async function setFavourites(category: string, items: z.input<typeof item>[]): Promise<ActionResult> {
  return runAction(async ({ db, user }) => {
    const cat = z.enum(CATEGORIES).parse(category);
    const list = z.array(item).max(5).parse(items);
    const rows = [];
    for (const [i, it] of list.entries()) {
      if ("music" in it) {
        if (!["song", "album", "artist"].includes(cat)) throw new UserError("Music can only be added to music favourites.");
        rows.push({ user_id: user.id, category: cat, position: i + 1, music: it.music, media_id: null });
      } else {
        let mediaId = "mediaId" in it ? it.mediaId : null;
        if (!mediaId && "source" in it) {
          if (!(isSource(it.source) || it.source === "manual")) throw new UserError("Unknown media source.");
          mediaId = await resolveMediaId(it.source as Source | "manual", it.externalId);
        }
        rows.push({ user_id: user.id, category: cat, position: i + 1, media_id: mediaId, music: null });
      }
    }
    const { error: delError } = await db.from("favourites").delete().eq("user_id", user.id).eq("category", cat);
    if (delError) throw new UserError(delError.message);
    if (rows.length) {
      const { error } = await db.from("favourites").insert(rows);
      if (error) throw new UserError(error.message);
    }
  });
}
