"use client";

import { MEDIA_TYPES, MEDIA_TYPE_META, formatDate, type DateFormat, type MediaType } from "@watchd/core";
import { MessageSquareText, Star } from "lucide-react";
import { useState } from "react";
import type { RecentItem } from "@/lib/dashboard";
import { FilterTabs } from "./filter-tabs";
import { MediaCard, TypeLabel } from "./media-card";
import { Rail, RailItem } from "./rail";

export function RecentRail({ items, dateFormat }: { items: RecentItem[]; dateFormat: DateFormat }) {
  const [type, setType] = useState<MediaType | "all">("all");
  const present = MEDIA_TYPES.filter((t) => items.some((i) => i.type === t));
  const shown = type === "all" ? items : items.filter((i) => i.type === type);
  return (
    <div className="space-y-3">
      {present.length > 1 && (
        <FilterTabs label="Filter by media type" value={type} onChange={setType} options={[{ key: "all" as const, label: "All" }, ...present.map((t) => ({ key: t, label: MEDIA_TYPE_META[t].plural }))]} />
      )}
      <Rail label="Recently watched and read">
        {shown.map((i) => (
          <RailItem key={i.key}>
            <MediaCard
              href={i.href}
              title={i.title}
              posterUrl={i.posterUrl}
              meta={
                <>
                  <p className="flex items-center gap-2">
                    <TypeLabel type={i.type} />
                    <span className="tabular-nums">{formatDate(i.date, dateFormat).replace(/ \d{4}$/, "")}</span>
                  </p>
                  {(i.rating != null || i.reviewed || i.rewatch) && (
                    <p className="flex items-center gap-2">
                      {i.rating != null && (
                        <span className="inline-flex items-center gap-1 text-foreground">
                          <Star className="size-3 fill-current text-accent" aria-hidden />
                          <span className="tabular-nums">{i.rating}</span>
                          <span className="sr-only">out of 10</span>
                        </span>
                      )}
                      {i.reviewed && (
                        <span className="inline-flex items-center gap-1" title="You reviewed this">
                          <MessageSquareText className="size-3" aria-hidden />
                          <span className="sr-only">Reviewed</span>
                        </span>
                      )}
                      {i.rewatch && <span>{i.type === "book" || i.type === "manga" ? "Reread" : "Rewatch"}</span>}
                    </p>
                  )}
                </>
              }
            />
          </RailItem>
        ))}
      </Rail>
    </div>
  );
}
