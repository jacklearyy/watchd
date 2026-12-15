import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

/** Poster or cover art with a graceful fallback. Uses <img> so any source host works. */
export function Poster({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  return (
    <div className={cn("@container relative aspect-[2/3] overflow-hidden rounded-lg border border-border bg-surface-raised", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className="size-full object-cover" />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 bg-gradient-to-b from-surface-raised to-surface p-2 text-center text-muted" role="img" aria-label={alt}>
          <ImageOff className="size-4 @[6rem]:size-5" aria-hidden />
          <span className="hidden text-xs leading-tight @[6rem]:line-clamp-3">{alt}</span>
        </div>
      )}
    </div>
  );
}
