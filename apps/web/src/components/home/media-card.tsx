import type { MediaType } from "@watchd/core";
import { MEDIA_TYPE_META } from "@watchd/core";
import { ImageOff } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The coloured dot that marks a media type everywhere on the dashboard. */
export function TypeDot({ type, className }: { type: MediaType; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-1.5 shrink-0 rounded-full", className)} style={{ background: `var(--type-${type})` }} />;
}

export function TypeLabel({ type }: { type: MediaType }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <TypeDot type={type} />
      {MEDIA_TYPE_META[type].label}
    </span>
  );
}

/**
 * Poster card for horizontal rails. Quick actions sit over the bottom of the
 * artwork and appear on hover or keyboard focus (always on touch screens).
 */
export function MediaCard({
  href,
  title,
  posterUrl,
  type,
  meta,
  badge,
  actions,
  progress,
}: {
  href: string;
  title: string;
  posterUrl: string | null;
  type?: MediaType;
  meta?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  progress?: number | null;
}) {
  return (
    <div className="group/card w-[var(--card-w)] shrink-0 snap-start">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-surface-raised ring-1 ring-inset ring-white/5">
        {posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={posterUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover transition-[filter] duration-200 group-hover/card:brightness-110" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-xs text-muted">
            <ImageOff className="size-5" aria-hidden />
            <span className="line-clamp-3">{title}</span>
          </div>
        )}
        <Link href={href} className="absolute inset-0 rounded-xl focus-visible:outline-none" tabIndex={-1} aria-hidden />
        {badge && <div className="pointer-events-none absolute left-2 top-2">{badge}</div>}
        {progress != null && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/50">
            <div className="h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
          </div>
        )}
        {actions && (
          <div className="absolute inset-x-2 bottom-3 flex justify-center gap-1 opacity-0 transition-opacity duration-150 group-hover/card:opacity-100 group-focus-within/card:opacity-100 [@media(hover:none)]:opacity-100">
            {actions}
          </div>
        )}
      </div>
      <Link href={href} className="mt-2 block rounded-sm text-sm font-medium leading-snug hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="line-clamp-2">{title}</span>
      </Link>
      {(meta || type) && <div className="mt-0.5 space-y-0.5 text-xs text-muted">{meta ?? (type && <TypeLabel type={type} />)}</div>}
    </div>
  );
}

/** Small round action button used over artwork. */
export function CardAction({ label, children, onClick, disabled, href }: { label: string; children: ReactNode; onClick?: () => void; disabled?: boolean; href?: string }) {
  const cls = "inline-flex size-8 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 [&_svg]:size-4";
  if (href)
    return (
      <Link href={href} aria-label={label} title={label} className={cls}>
        {children}
      </Link>
    );
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={cls}>
      {children}
    </button>
  );
}
