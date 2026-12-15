"use client";

import type { DateFormat } from "@watchd/core";
import { useState, useTransition } from "react";
import { deleteReview } from "@/actions/reviews";
import { Dialog } from "@/components/ui/dialog";
import { ReviewCard, ReviewEditor, type ReviewRow } from "../media/[source]/[id]/reviews";

export function ReviewItem({ review, mediaId, entryId, dateFormat }: { review: ReviewRow; mediaId: string; entryId: string | null; dateFormat: DateFormat }) {
  const [editing, setEditing] = useState(false);
  const [, start] = useTransition();
  return (
    <>
      <ReviewCard review={review} dateFormat={dateFormat} onEdit={() => setEditing(true)} onDelete={() => start(async () => void (await deleteReview(review.id)))} />
      <Dialog open={editing} onOpenChange={setEditing} title="Edit review" className="max-w-xl">
        <ReviewEditor mediaId={mediaId} entryId={entryId} review={review} rewatches={[]} defaultVisibility={review.visibility} onDone={() => setEditing(false)} />
      </Dialog>
    </>
  );
}
