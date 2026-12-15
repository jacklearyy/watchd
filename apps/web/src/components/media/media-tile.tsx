import Link from "next/link";
import type { ReactNode } from "react";
import { Poster } from "./poster";
import { ProgressBar } from "@/components/ui/progress";

/** Poster tile used across shelves and grids. */
export function MediaTile({ href, title, posterUrl, subtitle, progress, badge }: { href: string; title: string; posterUrl: string | null; subtitle?: ReactNode; progress?: number | null; badge?: ReactNode }) {
  return (
    <Link href={href} className="group block space-y-1.5">
      <div className="relative">
        <Poster src={posterUrl} alt={title} className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:border-accent/40" />
        {badge && <div className="absolute left-1.5 top-1.5">{badge}</div>}
      </div>
      {progress != null && <ProgressBar value={progress} label={`${title} progress`} />}
      <p className="line-clamp-2 text-sm font-medium leading-tight">{title}</p>
      {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
    </Link>
  );
}

export function Shelf({ children, empty }: { children: ReactNode[]; empty?: ReactNode }) {
  if (children.length === 0) return <>{empty}</>;
  return <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">{children.map((c, i) => <li key={i}>{c}</li>)}</ul>;
}
