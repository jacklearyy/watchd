"use client";

import { LIBRARY_STATUSES, MEDIA_TYPES, MEDIA_TYPE_META, statusLabel, type MediaType } from "@watchd/core";
import { useActionState, useState } from "react";
import { createManualMedia } from "@/actions/library";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action";

export function ManualForm({ defaultType, defaultTitle }: { defaultType: MediaType; defaultTitle: string }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(createManualMedia, {});
  const [type, setType] = useState<MediaType>(defaultType);
  const creator = { movie: "Director(s)", tv: "Creator(s)", anime: "Studio(s)", book: "Author(s)", manga: "Author(s)" }[type];
  return (
    <form action={action}>
      <Card className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Media type" htmlFor="type">
            <Select id="type" name="type" value={type} onChange={(e) => setType(e.target.value as MediaType)}>
              {MEDIA_TYPES.map((t) => <option key={t} value={t}>{MEDIA_TYPE_META[t].label}</option>)}
            </Select>
          </Field>
          <Field label="Add to library as" htmlFor="status">
            <Select id="status" name="status" defaultValue="planned">
              <option value="">Don&apos;t add yet</option>
              {LIBRARY_STATUSES.filter((s) => s !== "repeating").map((s) => <option key={s} value={s}>{statusLabel(s, type)}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Title" htmlFor="title"><Input id="title" name="title" required maxLength={300} defaultValue={defaultTitle} /></Field>
        <Field label="Alternative titles" htmlFor="alt_titles" hint="Separate with commas."><Input id="alt_titles" name="alt_titles" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Release date" htmlFor="release_date"><Input id="release_date" name="release_date" type="date" /></Field>
          <Field label={creator} htmlFor="creators" hint="Separate with commas."><Input id="creators" name="creators" /></Field>
        </div>
        <Field label="Genres" htmlFor="genres" hint="Separate with commas."><Input id="genres" name="genres" /></Field>
        <div className="grid gap-4 sm:grid-cols-3">
          {(type === "movie" || type === "tv" || type === "anime") && (
            <Field label={type === "movie" ? "Runtime (min)" : "Minutes per episode"} htmlFor="runtime_minutes"><Input id="runtime_minutes" name="runtime_minutes" type="number" min={1} /></Field>
          )}
          {(type === "tv" || type === "anime") && (
            <>
              <Field label="Episodes" htmlFor="episode_count"><Input id="episode_count" name="episode_count" type="number" min={1} /></Field>
              <Field label="Seasons" htmlFor="season_count"><Input id="season_count" name="season_count" type="number" min={1} /></Field>
            </>
          )}
          {type === "manga" && (
            <>
              <Field label="Chapters" htmlFor="chapter_count"><Input id="chapter_count" name="chapter_count" type="number" min={1} /></Field>
              <Field label="Volumes" htmlFor="volume_count"><Input id="volume_count" name="volume_count" type="number" min={1} /></Field>
            </>
          )}
          {type === "book" && <Field label="Pages" htmlFor="page_count"><Input id="page_count" name="page_count" type="number" min={1} /></Field>}
        </div>
        <Field label="Poster or cover image URL" htmlFor="poster_url" hint="Optional. Must start with https://"><Input id="poster_url" name="poster_url" type="url" placeholder="https://" /></Field>
        <Field label="Synopsis" htmlFor="synopsis"><Textarea id="synopsis" name="synopsis" rows={4} /></Field>
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create title"}</Button></div>
      </Card>
    </form>
  );
}
