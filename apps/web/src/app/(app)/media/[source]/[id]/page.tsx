import { MEDIA_TYPE_META, statusLabel, type LibraryStatus } from "@watchd/core";
import { getMediaDetails, isSource, MetadataError } from "@watchd/metadata";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Poster } from "@/components/media/poster";
import { getCurrentUser } from "@/lib/auth";
import { metadataConfig } from "@/lib/metadata";
import { findMediaId } from "@/lib/media-store";
import { createClient } from "@/lib/supabase/server";
import { LibraryControl } from "./library-control";

const load = cache(async (source: string, id: string) => {
  if (!isSource(source)) notFound();
  try {
    return await getMediaDetails(source, decodeURIComponent(id), metadataConfig());
  } catch (e) {
    if (e instanceof MetadataError && e.status === 404) notFound();
    throw e;
  }
});

export async function generateMetadata({ params }: PageProps<"/media/[source]/[id]">): Promise<Metadata> {
  const { source, id } = await params;
  const d = await load(source, id);
  return { title: d.title, description: d.synopsis?.slice(0, 160) };
}

function formatLength(d: Awaited<ReturnType<typeof load>>) {
  const parts: string[] = [];
  if (d.type === "movie" && d.runtimeMinutes) parts.push(`${d.runtimeMinutes} min`);
  if (d.seasonCount) parts.push(`${d.seasonCount} season${d.seasonCount === 1 ? "" : "s"}`);
  if (d.episodeCount) parts.push(`${d.episodeCount} episodes`);
  if (d.type !== "movie" && d.runtimeMinutes) parts.push(`${d.runtimeIsEstimate ? "~" : ""}${d.runtimeMinutes} min per episode`);
  if (d.chapterCount) parts.push(`${d.chapterCount} chapters`);
  if (d.volumeCount) parts.push(`${d.volumeCount} volumes`);
  if (d.pageCount) parts.push(`${d.pageCount} pages`);
  return parts.join(" · ");
}

export default async function MediaPage({ params }: PageProps<"/media/[source]/[id]">) {
  const { source, id } = await params;
  const d = await load(source, id);
  const user = await getCurrentUser();

  let status: LibraryStatus | null = null;
  if (user) {
    const mediaId = await findMediaId(d.source, d.externalId).catch(() => null);
    if (mediaId) {
      const supabase = await createClient();
      const { data } = await supabase.from("library_entries").select("status").eq("media_id", mediaId).maybeSingle();
      status = (data?.status as LibraryStatus) ?? null;
    }
  }

  const length = formatLength(d);
  const people = d.credits.slice(0, 12);

  return (
    <article className="-mx-4 -mt-6 md:-mx-6">
      <div className="relative h-56 overflow-hidden bg-surface-raised md:h-80">
        {d.backdropUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.backdropUrl} alt="" className="size-full object-cover opacity-60" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
      </div>

      <div className="relative mx-auto -mt-28 grid max-w-6xl gap-6 px-4 md:-mt-40 md:grid-cols-[220px_1fr] md:px-6">
        <div className="mx-auto w-40 md:w-full">
          <Poster src={d.posterUrl} alt={d.title} className="shadow-2xl" />
        </div>
        <div className="space-y-5 pt-2 md:pt-24">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-accent">{MEDIA_TYPE_META[d.type].label}</p>
            <h1 className="text-3xl font-semibold tracking-tight">{d.title}</h1>
            {d.altTitles.length > 0 && <p className="mt-1 text-sm text-muted">{d.altTitles.slice(0, 3).join(" · ")}</p>}
            <p className="mt-2 text-sm text-muted">
              {[d.releaseDate ?? d.year, length, d.status].filter(Boolean).join(" · ")}
            </p>
          </div>

          <LibraryControl
            source={d.source}
            externalId={d.externalId}
            type={d.type}
            current={status}
            signedIn={Boolean(user)}
            currentLabel={status ? statusLabel(status, d.type) : null}
          />

          {d.communityRating != null && (
            <p className="text-sm">
              <span className="font-semibold">{d.communityRating.toFixed(1)}</span>
              <span className="text-muted"> / 10 community rating</span>
            </p>
          )}

          {d.genres.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Genres">
              {d.genres.map((g) => (
                <li key={g} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">{g}</li>
              ))}
            </ul>
          )}

          {d.synopsis && <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed">{d.synopsis}</p>}

          {d.trailerUrl && (
            <a href={d.trailerUrl} target="_blank" rel="noreferrer" className="inline-block text-sm text-accent hover:underline">
              Watch the trailer
            </a>
          )}

          {people.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold">Cast and crew</h2>
              <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {people.map((p, i) => (
                  <li key={`${p.name}-${i}`}>
                    {p.name} <span className="text-muted">{p.role}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {d.source === "tmdb" && (
            <p className="text-xs text-muted">Data from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          )}
          {d.source === "anilist" && <p className="text-xs text-muted">Data from AniList.</p>}
          {d.source === "openlibrary" && <p className="text-xs text-muted">Data from Open Library.</p>}
        </div>
      </div>
    </article>
  );
}
