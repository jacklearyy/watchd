"use client";

import { ratingDescription } from "@watchd/core";
import { Star } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";

/** 1–10 rating in half points with its description (e.g. 8 — Excellent). */
export function RatingInput({
  value,
  onChange,
  name,
  disabled,
}: {
  value: number | null;
  onChange?: (v: number | null) => void;
  name?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const [v, setV] = useState<number | null>(value);
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? v;
  const set = (n: number | null) => {
    setV(n);
    onChange?.(n);
  };
  return (
    <div className="space-y-1.5">
      {name && <input type="hidden" name={name} value={v ?? ""} />}
      <div className="flex items-center gap-3">
        <div className="flex" onMouseLeave={() => setHover(null)} aria-hidden>
          {Array.from({ length: 10 }, (_, i) => {
            const full = i + 1;
            const fill = shown == null ? 0 : shown >= full ? 1 : shown >= full - 0.5 ? 0.5 : 0;
            return (
              <span key={i} className="relative size-5">
                <Star className="absolute inset-0 size-5 text-border" />
                <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                  <Star className="size-5 fill-accent text-accent" />
                </span>
                {!disabled && (
                  <>
                    <button type="button" tabIndex={-1} className="absolute inset-y-0 left-0 w-1/2" onMouseEnter={() => setHover(full - 0.5)} onClick={() => set(full - 0.5 < 1 ? 1 : full - 0.5)} />
                    <button type="button" tabIndex={-1} className="absolute inset-y-0 right-0 w-1/2" onMouseEnter={() => setHover(full)} onClick={() => set(full)} />
                  </>
                )}
              </span>
            );
          })}
        </div>
        <span className="min-w-28 text-sm tabular-nums" aria-live="polite">
          {shown != null ? (
            <>
              <strong className="font-semibold">{shown}</strong> <span className="text-muted">— {ratingDescription(shown)}</span>
            </>
          ) : (
            <span className="text-muted">Not rated</span>
          )}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <label htmlFor={id} className="sr-only">Rating out of 10</label>
        <input
          id={id}
          type="range"
          min={0}
          max={10}
          step={0.5}
          disabled={disabled}
          value={v ?? 0}
          onChange={(e) => {
            const n = Number(e.target.value);
            set(n < 1 ? null : n);
          }}
          aria-valuetext={v == null ? "Not rated" : `${v} out of 10, ${ratingDescription(v)}`}
          className={cn("h-1 w-full max-w-60 cursor-pointer accent-[var(--accent)]")}
        />
        {v != null && !disabled && (
          <button type="button" onClick={() => set(null)} className="text-xs text-muted hover:text-foreground">
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

export function RatingBadge({ rating, className }: { rating: number | null; className?: string }) {
  if (rating == null) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium tabular-nums", className)} title={ratingDescription(rating)}>
      <Star className="size-3 fill-accent text-accent" aria-hidden />
      {rating}
    </span>
  );
}
