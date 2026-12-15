"use client";

import type { MediaType } from "@watchd/core";
import { ChevronLeft, ChevronRight, Info, Pause, Play, Plus, Star } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { addToLibrary, quickIncrement } from "@/actions/library";
import { startNow } from "@/actions/watchlist";
import { cn } from "@/lib/utils";
import { TypeDot } from "./media-card";

export type HeroAction =
  | { kind: "link"; label: string; href: string }
  | { kind: "increment"; label: string; entryId: string; amount: number }
  | { kind: "start"; label: string; entryId: string }
  | { kind: "add"; label: string; source: string; externalId: string };

export interface HeroSlide {
  key: string;
  reason: string;
  type: MediaType;
  title: string;
  href: string;
  synopsis: string | null;
  meta: string[];
  rating: number | null;
  backdropUrl: string | null;
  posterUrl: string | null;
  actions: HeroAction[];
}

const ROTATE_MS = 9000;

function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

function ActionButton({ action, primary }: { action: HeroAction; primary: boolean }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const cls = cn(
    "inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 [&_svg]:size-4",
    primary ? "bg-white text-neutral-950 hover:bg-white/90" : "bg-white/12 text-white backdrop-blur hover:bg-white/20",
  );
  if (action.kind === "link")
    return (
      <Link href={action.href} className={cls}>
        <Info aria-hidden /> {action.label}
      </Link>
    );
  const run = () =>
    start(async () => {
      const r =
        action.kind === "increment" ? await quickIncrement(action.entryId, action.amount) : action.kind === "start" ? await startNow(action.entryId) : await addToLibrary(action.source, action.externalId, "planned");
      setDone(r.error ?? (action.kind === "add" ? "Added to watchlist" : action.kind === "start" ? "Started" : "Logged"));
    });
  return (
    <button type="button" className={cls} onClick={run} disabled={pending || (done != null && action.kind !== "increment")}>
      {action.kind === "add" ? <Plus aria-hidden /> : <Play aria-hidden />}
      {pending ? "Saving" : (done ?? action.label)}
    </button>
  );
}

/** Large rotating feature at the top of the dashboard. Pauses on hover, focus or any interaction. */
export function HeroCarousel({ slides, autoRotate }: { slides: HeroSlide[]; autoRotate: boolean }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [stopped, setStopped] = useState(!autoRotate);
  const reduced = useReducedMotion();
  const playing = !stopped && !hovered && !reduced && slides.length > 1;

  const go = useCallback((i: number) => setIndex((i + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => go(index + 1), ROTATE_MS);
    return () => clearTimeout(t);
  }, [playing, index, go]);

  if (slides.length === 0) return null;
  const s = slides[Math.min(index, slides.length - 1)]!;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured for you"
      className="relative isolate overflow-hidden rounded-2xl bg-surface"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHovered(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") { setStopped(true); go(index + 1); }
        if (e.key === "ArrowLeft") { setStopped(true); go(index - 1); }
      }}
    >
      <div className="relative h-[clamp(380px,56vh,540px)]">
        {slides.map((slide, i) => (
          <div
            key={slide.key}
            aria-hidden={i !== index}
            className={cn("absolute inset-0", !reduced && "transition-opacity duration-700 ease-out", i === index ? "opacity-100" : "pointer-events-none opacity-0")}
          >
            {slide.backdropUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={slide.backdropUrl} alt="" loading={i === 0 ? "eager" : "lazy"} className="absolute inset-0 size-full object-cover" />
            ) : slide.posterUrl ? (
              // No backdrop: show the poster on the right over the plain surface.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={slide.posterUrl} alt="" loading="lazy" className="absolute right-6 top-1/2 hidden h-[82%] -translate-y-1/2 rounded-xl object-cover shadow-2xl sm:block md:right-12" />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/45 to-black/0" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/0" />
          </div>
        ))}

        <div key={s.key} className={cn("absolute inset-x-0 bottom-0 max-w-2xl p-5 text-white sm:p-8", !reduced && "animate-[rise-in_400ms_ease-out]")} aria-live={playing ? "off" : "polite"}>
          <p className="flex items-center gap-2 text-sm text-white/75">
            <TypeDot type={s.type} className="size-2" />
            {s.reason}
          </p>
          <h2 className="mt-2 text-3xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-5xl">
            <Link href={s.href} className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {s.title}
            </Link>
          </h2>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/75">
            {s.meta.map((m) => (
              <span key={m}>{m}</span>
            ))}
            {s.rating != null && (
              <span className="inline-flex items-center gap-1 text-white">
                <Star className="size-3.5 fill-current text-accent" aria-hidden />
                <span className="tabular-nums">{s.rating}</span>
                <span className="sr-only">your rating out of 10</span>
              </span>
            )}
          </p>
          {s.synopsis && <p className="mt-3 line-clamp-2 max-w-xl text-sm leading-relaxed text-white/80 sm:line-clamp-3">{s.synopsis}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            {s.actions.slice(0, 2).map((a, i) => (
              <ActionButton key={a.kind + a.label} action={a} primary={i === 0} />
            ))}
          </div>
        </div>

        {slides.length > 1 && (
          <div className="absolute right-4 top-4 flex items-center gap-1 sm:bottom-8 sm:right-8 sm:top-auto">
            <div className="mr-2 hidden items-center gap-1.5 sm:flex" role="tablist" aria-label="Choose slide">
              {slides.map((slide, i) => (
                <button
                  key={slide.key}
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`${i + 1} of ${slides.length}: ${slide.title}`}
                  onClick={() => (setStopped(true), go(i))}
                  className={cn("h-1.5 rounded-full transition-[width,background-color] duration-300", i === index ? "w-6 bg-white" : "w-1.5 bg-white/40 hover:bg-white/70")}
                />
              ))}
            </div>
            {[
              { label: "Previous", icon: ChevronLeft, run: () => go(index - 1) },
              { label: "Next", icon: ChevronRight, run: () => go(index + 1) },
            ].map(({ label, icon: Icon, run }) => (
              <button key={label} type="button" aria-label={`${label} slide`} onClick={() => (setStopped(true), run())} className="inline-flex size-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Icon className="size-4" aria-hidden />
              </button>
            ))}
            {!reduced && (
              <button type="button" aria-label={stopped ? "Resume rotation" : "Pause rotation"} onClick={() => setStopped((v) => !v)} className="inline-flex size-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {stopped ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
