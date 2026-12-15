"use client";

import { ArrowLeft, ArrowRight, Music, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { setFavourites } from "@/actions/favourites";
import { Poster } from "@/components/media/poster";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Music = { mbid: string; title: string; artist: string | null; year: number | null; coverUrl: string | null };
export interface FavItem {
  key: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  href: string | null;
  ref: { mediaId: string } | { music: Music };
  starred?: boolean;
}

const MAX = 5;

export function FavouritesEditor({ category, label, initial, candidates }: { category: string; label: string; initial: FavItem[]; candidates: FavItem[] | null }) {
  const [items, setItems] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);

  const update = (next: FavItem[]) => { setItems(next); setDirty(true); setMsg(null); };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x!);
    update(next);
  };
  const save = () => start(async () => {
    const r = await setFavourites(category, items.map((i) => i.ref));
    setMsg(r.error ?? "Saved");
    if (!r.error) setDirty(false);
  });
  const isMusic = candidates == null;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{label} <span className="font-normal text-muted">({items.length}/{MAX})</span></h2>
        <div className="flex items-center gap-2">
          {msg && <span role="status" className="text-xs text-muted">{msg}</span>}
          {dirty && <Button size="sm" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save order"}</Button>}
        </div>
      </div>
      <ol className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {items.map((it, i) => (
          <li
            key={it.key}
            draggable
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (drag != null) move(drag, i); setDrag(null); }}
            className={cn("group relative space-y-1", drag === i && "opacity-40")}
          >
            <span className="absolute -left-1.5 -top-1.5 z-10 flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{i + 1}</span>
            {it.href ? <Link href={it.href}><Poster src={it.imageUrl} alt={it.title} /></Link> : <Poster src={it.imageUrl} alt={it.title} className={isMusic ? "aspect-square" : undefined} />}
            <p className="line-clamp-1 text-sm font-medium">{it.title}</p>
            {it.subtitle && <p className="line-clamp-1 text-xs text-muted">{it.subtitle}</p>}
            <div className="flex gap-0.5">
              <Button size="icon" variant="ghost" className="size-7" aria-label={`Move ${it.title} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowLeft aria-hidden /></Button>
              <Button size="icon" variant="ghost" className="size-7" aria-label={`Move ${it.title} later`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}><ArrowRight aria-hidden /></Button>
              <Button size="icon" variant="ghost" className="size-7" aria-label={`Remove ${it.title}`} onClick={() => update(items.filter((_, j) => j !== i))}><X aria-hidden /></Button>
            </div>
          </li>
        ))}
        {items.length < MAX && (
          <li>
            <button onClick={() => setPicking(true)} className={cn("flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-sm text-muted transition-colors hover:border-accent hover:text-foreground", isMusic ? "aspect-square" : "aspect-[2/3]")}>
              <Plus className="size-5" aria-hidden /> Add
            </button>
          </li>
        )}
      </ol>
      <Dialog open={picking} onOpenChange={setPicking} title={`Add to ${label.toLowerCase()}`} className="max-w-xl">
        {isMusic ? (
          <MusicPicker kind={category as "song" | "album" | "artist"} onPick={(m) => { update([...items, { key: m.mbid || m.title, title: m.title, subtitle: [m.artist, m.year].filter(Boolean).join(" · ") || null, imageUrl: m.coverUrl, href: null, ref: { music: m } }]); setPicking(false); }} />
        ) : (
          <LibraryPicker candidates={candidates.filter((c) => !items.some((i) => i.key === c.key))} onPick={(c) => { update([...items, c]); setPicking(false); }} />
        )}
      </Dialog>
    </div>
  );
}

function LibraryPicker({ candidates, onPick }: { candidates: FavItem[]; onPick: (c: FavItem) => void }) {
  const [q, setQ] = useState("");
  const list = candidates.filter((c) => c.title.toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter your library" className="pl-9" aria-label="Filter your library" />
      </div>
      {candidates.length === 0 ? (
        <p className="text-sm text-muted">Add titles of this type to your library first.</p>
      ) : (
        <ul className="grid max-h-[50dvh] grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-5">
          {list.map((c) => (
            <li key={c.key}>
              <button onClick={() => onPick(c)} className="w-full space-y-1 text-left">
                <Poster src={c.imageUrl} alt={c.title} className="hover:border-accent" />
                <p className="line-clamp-2 text-xs">{c.starred && "♥ "}{c.title}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MusicPicker({ kind, onPick }: { kind: "song" | "album" | "artist"; onPick: (m: Music) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ q: string; items: Music[]; error?: string } | null>(null);
  const [manual, setManual] = useState({ title: "", artist: "" });
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/music?kind=${kind}&q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then(async (r) => { const b = await r.json(); setResults({ q: term, items: r.ok ? b.results : [], error: r.ok ? undefined : b.error }); })
        .catch((e: Error) => e.name !== "AbortError" && setResults({ q: term, items: [], error: "Search failed." }));
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, kind]);
  const loading = q.trim().length >= 2 && results?.q !== q.trim();
  return (
    <div className="space-y-4">
      <div className="relative">
        <Music className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search MusicBrainz for ${kind}s`} className="pl-9" aria-label="Search music" />
      </div>
      {loading && <p className="text-sm text-muted">Searching…</p>}
      {results?.error && <p className="text-sm text-danger">{results.error}</p>}
      <ul className="max-h-[40dvh] space-y-1 overflow-y-auto">
        {!loading && results?.items.map((m) => (
          <li key={m.mbid}>
            <button onClick={() => onPick(m)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-surface-raised">
              <div className="size-10 shrink-0 overflow-hidden rounded bg-surface-raised">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {m.coverUrl && <img src={m.coverUrl} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />}
              </div>
              <span className="min-w-0"><span className="block truncate text-sm">{m.title}</span><span className="block truncate text-xs text-muted">{[m.artist, m.year].filter(Boolean).join(" · ")}</span></span>
            </button>
          </li>
        ))}
      </ul>
      <form className="space-y-2 border-t border-border pt-3" onSubmit={(e) => { e.preventDefault(); if (manual.title.trim()) onPick({ mbid: "", title: manual.title.trim(), artist: manual.artist.trim() || null, year: null, coverUrl: null }); }}>
        <p className="text-xs text-muted">Can&apos;t find it? Add it by hand.</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Field label={kind === "artist" ? "Artist" : "Title"} htmlFor="m-title"><Input id="m-title" value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} /></Field>
          {kind !== "artist" && <Field label="Artist" htmlFor="m-artist"><Input id="m-artist" value={manual.artist} onChange={(e) => setManual({ ...manual, artist: e.target.value })} /></Field>}
          <Button type="submit" variant="secondary" className="self-end">Add</Button>
        </div>
      </form>
    </div>
  );
}
