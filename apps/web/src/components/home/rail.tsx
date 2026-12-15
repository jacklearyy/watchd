"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, type ReactNode } from "react";

/** Horizontal, scroll-snapping row of cards with arrow buttons on wider screens. */
export function Rail({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <div className="group/rail relative">
      <div ref={ref} role="list" aria-label={label} className="relative -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-1 px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      {[-1, 1].map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => scroll(d as 1 | -1)}
          aria-label={d < 0 ? `Scroll ${label} back` : `Scroll ${label} forward`}
          className={`absolute top-[calc(var(--card-w)*0.75)] hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/95 text-foreground opacity-0 shadow-sm transition-opacity hover:bg-surface-raised focus-visible:opacity-100 group-hover/rail:opacity-100 md:flex ${d < 0 ? "-left-3" : "-right-3"}`}
        >
          {d < 0 ? <ChevronLeft className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
        </button>
      ))}
    </div>
  );
}

export function RailItem({ children }: { children: ReactNode }) {
  return <div role="listitem">{children}</div>;
}
