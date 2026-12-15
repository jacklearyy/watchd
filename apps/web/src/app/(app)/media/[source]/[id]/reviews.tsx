"use client";

import { formatDate, storedToRating, type DateFormat } from "@watchd/core";
import { EyeOff, Lock, MessageSquarePlus, Pencil, Trash2 } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import { deleteReview, saveReview } from "@/actions/reviews";
import { RatingBadge, RatingInput } from "@/components/media/rating-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import type { ActionResult } from "@/lib/action";

export interface ReviewRow {
  id: string;
  rating: number | null;
  body: string | null;
  contains_spoilers: boolean;
  visibility: "public" | "private";
  published_at: string | null;
  created_at: string;
  updated_at: string;
  consumption_event_id: string | null;
}

export function ReviewEditor({
  mediaId,
  entryId,
  review,
  rewatches,
  defaultVisibility,
  onDone,
}: {
  mediaId: string;
  entryId: string | null;
  review?: ReviewRow;
  rewatches: { id: string; label: string }[];
  defaultVisibility: "public" | "private";
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(saveReview, {});
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={review?.id ?? ""} />
      <input type="hidden" name="mediaId" value={mediaId} />
      <input type="hidden" name="entryId" value={entryId ?? ""} />
      <div>
        <p className="mb-1.5 text-sm font-medium">Rating <span className="font-normal text-muted">(optional)</span></p>
        <RatingInput name="rating" value={review?.rating != null ? storedToRating(review.rating) : null} />
      </div>
      <Field label="Review" htmlFor="body" hint="Optional if you've given a rating.">
        <Textarea id="body" name="body" rows={7} defaultValue={review?.body ?? ""} maxLength={20000} />
      </Field>
      {rewatches.length === 0 && <input type="hidden" name="eventId" value={review?.consumption_event_id ?? ""} />}
      {rewatches.length > 0 && (
        <Field label="Which viewing is this about?" htmlFor="eventId">
          <Select id="eventId" name="eventId" defaultValue={review?.consumption_event_id ?? ""}>
            <option value="">Not linked to a specific viewing</option>
            {rewatches.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </Select>
        </Field>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="spoilers" defaultChecked={review?.contains_spoilers} className="size-4 accent-[var(--accent)]" /> Contains spoilers
        </label>
        <label htmlFor="visibility" className="sr-only">Visibility</label>
        <Select id="visibility" name="visibility" defaultValue={review?.visibility ?? defaultVisibility} className="w-auto">
          <option value="public">Public</option>
          <option value="private">Private (only you)</option>
        </Select>
      </div>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="submit" name="intent" value="draft" variant="secondary" disabled={pending}>Save draft</Button>
        <Button type="submit" name="intent" value="publish" disabled={pending}>{pending ? "Saving…" : review?.published_at ? "Update" : "Publish"}</Button>
      </div>
    </form>
  );
}

export function ReviewCard({ review, dateFormat, onEdit, onDelete }: { review: ReviewRow; dateFormat: DateFormat; onEdit?: () => void; onDelete?: () => void }) {
  const [revealed, setRevealed] = useState(!review.contains_spoilers);
  return (
    <article className="space-y-2 rounded-[var(--radius-card)] border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <RatingBadge rating={review.rating != null ? storedToRating(review.rating) : null} className="text-sm text-foreground" />
        <span>{review.published_at ? `Published ${formatDate(review.published_at.slice(0, 10), dateFormat)}` : "Draft"}</span>
        {review.updated_at.slice(0, 16) !== review.created_at.slice(0, 16) && <span>· edited</span>}
        {review.visibility === "private" && <Badge tone="muted"><Lock className="size-3" aria-hidden /> Private</Badge>}
        {review.contains_spoilers && <Badge tone="danger">Spoilers</Badge>}
        <span className="ml-auto flex gap-1">
          {onEdit && <Button size="sm" variant="ghost" onClick={onEdit} aria-label="Edit review"><Pencil aria-hidden /></Button>}
          {onDelete && <ConfirmButton size="sm" variant="ghost" onConfirm={onDelete} confirmLabel="Delete?" aria-label="Delete review"><Trash2 aria-hidden /></ConfirmButton>}
        </span>
      </div>
      {review.body &&
        (revealed ? (
          <p className="whitespace-pre-line text-sm leading-relaxed">{review.body}</p>
        ) : (
          <button onClick={() => setRevealed(true)} className="flex items-center gap-2 text-sm text-muted hover:text-foreground">
            <EyeOff className="size-4" aria-hidden /> This review contains spoilers. Show it.
          </button>
        ))}
      {!review.body && <p className="text-sm text-muted">Rated without a review.</p>}
    </article>
  );
}

export function ReviewSection({
  mediaId,
  entryId,
  reviews,
  rewatches,
  dateFormat,
  defaultVisibility,
}: {
  mediaId: string;
  entryId: string;
  reviews: ReviewRow[];
  rewatches: { id: string; label: string }[];
  dateFormat: DateFormat;
  defaultVisibility: "public" | "private";
}) {
  const [editing, setEditing] = useState<ReviewRow | "new" | null>(null);
  const [, start] = useTransition();
  return (
    <section id="reviews" className="scroll-mt-20 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Your reviews</h2>
        <Button size="sm" variant="secondary" onClick={() => setEditing("new")}>
          <MessageSquarePlus aria-hidden /> {reviews.length ? "Review again" : "Write a review"}
        </Button>
      </div>
      {reviews.length === 0 && <p className="text-sm text-muted">No reviews yet. You can rate without reviewing, or review without rating.</p>}
      {reviews.map((r) => (
        <ReviewCard key={r.id} review={r} dateFormat={dateFormat} onEdit={() => setEditing(r)} onDelete={() => start(async () => void (await deleteReview(r.id)))} />
      ))}
      <Dialog open={editing != null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? "Write a review" : "Edit review"} className="max-w-xl">
        {editing != null && (
          <ReviewEditor
            mediaId={mediaId}
            entryId={entryId}
            review={editing === "new" ? undefined : editing}
            rewatches={rewatches}
            defaultVisibility={defaultVisibility}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </section>
  );
}
