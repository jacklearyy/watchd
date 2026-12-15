"use client";

import { cn } from "@/lib/utils";

/** Small segmented filter used inside dashboard sections. */
export function FilterTabs<T extends string>({ options, value, onChange, label }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.key}
          role="tab"
          type="button"
          aria-selected={o.key === value}
          onClick={() => onChange(o.key)}
          className={cn(
            "h-7 shrink-0 rounded-md px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            o.key === value ? "bg-surface-raised font-medium text-foreground" : "text-muted hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
