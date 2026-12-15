import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

/** Poster or cover art with a graceful fallback. Uses <img> so any source host works. */
export function Poster({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  return (
    <div className={cn("relative aspect-[2/3] overflow-hidden rounded-lg border border-border bg-surface-raised", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className="size-full object-cover" />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 p-2 text-center text-xs text-muted">
          <ImageOff className="size-5" aria-hidden />
          <span className="line-clamp-3">{alt}</span>
        </div>
      )}
    </div>
  );
}
