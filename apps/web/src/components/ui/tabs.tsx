import Link from "next/link";
import { cn } from "@/lib/utils";

/** Link-based tabs: each tab is a URL so views are shareable and work without JavaScript. */
export function LinkTabs({ tabs, current, label }: { tabs: { key: string; label: string; href: string }[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b border-border">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? "page" : undefined}
          className={cn(
            "whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors",
            t.key === current ? "border-accent font-medium text-foreground" : "border-transparent text-muted hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Segmented({ options, current, label }: { options: { key: string; label: string; href: string }[]; current: string; label: string }) {
  return (
    <div className="flex gap-1 rounded-lg border border-border p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <Link
          key={o.key}
          href={o.href}
          aria-current={o.key === current ? "true" : undefined}
          className={cn("rounded-md px-3 py-1 text-xs", o.key === current ? "bg-surface-raised text-foreground" : "text-muted hover:text-foreground")}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}
