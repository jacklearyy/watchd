import { cn } from "@/lib/utils";

export function Badge({ children, tone = "default", className, title }: { children: React.ReactNode; tone?: "default" | "accent" | "muted" | "danger" | "demo"; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none",
        tone === "default" && "border-border text-foreground",
        tone === "accent" && "border-accent/40 bg-accent/15 text-accent",
        tone === "muted" && "border-border text-muted",
        tone === "danger" && "border-danger/40 bg-danger/10 text-danger",
        tone === "demo" && "border-sky-500/40 bg-sky-500/10 text-sky-400",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Marks sample data so it is never confused with the user's real records. */
export function DemoBadge() {
  return <Badge tone="demo" title="Sample data. Remove it in Settings → Data.">Sample</Badge>;
}
