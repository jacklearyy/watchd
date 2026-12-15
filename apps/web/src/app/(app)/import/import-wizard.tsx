"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp } from "lucide-react";
import {
  GENERIC_FIELDS,
  MEDIA_TYPES,
  MEDIA_TYPE_META,
  csvObjects,
  detectDuplicates,
  guessMapping,
  parseAniList,
  parseGeneric,
  parseGoodreads,
  parseLetterboxd,
  parseMal,
  statusLabel,
  type FieldMapping,
  type ImportFormat,
  type ImportRow,
  type MediaType,
} from "@watchd/core";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { ProgressBar } from "@/components/ui/progress";
import { importRows, libraryKeys, type ImportSummary } from "@/actions/data";

const FORMATS: { key: ImportFormat; label: string; accept: string; help: string }[] = [
  { key: "letterboxd", label: "Letterboxd", accept: ".csv", help: "Settings → Import & Export → Export your data. Upload diary.csv for full history (rewatches included), or ratings.csv, watched.csv, watchlist.csv or reviews.csv." },
  { key: "mal", label: "MyAnimeList", accept: ".xml,.gz", help: "Profile → Export lists. Upload the anime or manga export (.xml, or the .xml.gz as downloaded)." },
  { key: "anilist", label: "AniList", accept: ".json", help: "Settings → Lists → Export. Upload the JSON file (anime and manga lists)." },
  { key: "goodreads", label: "Goodreads", accept: ".csv", help: "My Books → Import and export → Export library. Upload goodreads_library_export.csv." },
  { key: "generic", label: "Other CSV", accept: ".csv", help: "Any spreadsheet saved as CSV with a header row. You'll match its columns to Watchd fields next." },
];

const BATCH = 100;
type Row = ImportRow & { duplicate: "library" | "file" | null };

export function ImportWizard() {
  const [format, setFormat] = useState<ImportFormat>("letterboxd");
  const [fileName, setFileName] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [mapping, setMapping] = useState<FieldMapping>({});
  const [headers, setHeaders] = useState<string[]>([]);
  const [defaultType, setDefaultType] = useState<MediaType>("movie");
  const [ratingScale, setRatingScale] = useState<5 | 10>(10);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [skipLibraryDupes, setSkipLibraryDupes] = useState(true);
  const [matchOnline, setMatchOnline] = useState(true);
  const [reviewVisibility, setReviewVisibility] = useState<"public" | "private">("private");
  const [filter, setFilter] = useState<"all" | "errors" | "duplicates">("all");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const meta = FORMATS.find((f) => f.key === format)!;

  async function onFile(file: File | undefined) {
    setRows(null);
    setSummary(null);
    setParseError(null);
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return setParseError("Files must be 20 MB or smaller.");
    const content = file.name.endsWith(".gz") ? await new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).text() : await file.text();
    setFileName(file.name);
    setText(content);
    if (format === "generic") {
      const { headers: h } = csvObjects(content);
      setHeaders(h);
      setMapping(guessMapping(h));
    } else await buildPreview(content, format);
  }

  async function buildPreview(content: string, fmt: ImportFormat, map = mapping) {
    try {
      let parsed: ImportRow[];
      if (fmt === "letterboxd") parsed = parseLetterboxd(content);
      else if (fmt === "mal") parsed = parseMal(content);
      else if (fmt === "anilist") parsed = parseAniList(content);
      else if (fmt === "goodreads") parsed = parseGoodreads(content);
      else {
        if (!map.title) return setParseError("Choose which column holds the title.");
        parsed = parseGeneric(content, map, defaultType, ratingScale);
      }
      if (parsed.length === 0) return setParseError("No rows found. Check you chose the right file and format.");
      const keys = new Set(await libraryKeys());
      setRows(detectDuplicates(parsed, keys));
      setParseError(null);
    } catch (e) {
      setParseError(e instanceof Error ? `Couldn't read that file: ${e.message}` : "Couldn't read that file.");
    }
  }

  const counts = useMemo(() => {
    const r = rows ?? [];
    return {
      total: r.length,
      errors: r.filter((x) => x.errors.length).length,
      library: r.filter((x) => x.duplicate === "library").length,
      file: r.filter((x) => x.duplicate === "file").length,
    };
  }, [rows]);

  const toImport = useMemo(
    () => (rows ?? []).filter((r) => r.errors.length === 0 && !(skipLibraryDupes && r.duplicate === "library")),
    [rows, skipLibraryDupes],
  );

  const shown = (rows ?? []).filter((r) => (filter === "errors" ? r.errors.length > 0 : filter === "duplicates" ? r.duplicate : true));

  async function run() {
    setRunError(null);
    const total: ImportSummary = { imported: 0, rewatches: 0, skipped: 0, matched: 0, failed: [] };
    setProgress({ done: 0, total: toImport.length });
    for (let i = 0; i < toImport.length; i += BATCH) {
      const batch = toImport.slice(i, i + BATCH).map((r) => ({ ...r, errors: undefined }));
      const res = await importRows(batch, { matchOnline, reviewVisibility });
      if (res.error || !res.data) {
        setRunError(`${res.error ?? "The import stopped."} Rows before line ${batch[0]!.line} were saved; you can re-run the import and they'll be skipped as duplicates.`);
        break;
      }
      total.imported += res.data.imported;
      total.rewatches += res.data.rewatches;
      total.skipped += res.data.skipped;
      total.matched += res.data.matched;
      total.failed.push(...res.data.failed);
      setProgress({ done: Math.min(i + BATCH, toImport.length), total: toImport.length });
    }
    setSummary({ ...total, skipped: total.skipped + (rows!.length - toImport.length) });
  }

  if (summary) {
    return (
      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2 text-lg font-semibold"><CheckCircle2 className="size-5 text-accent" aria-hidden /> Import finished</div>
        <ul className="grid gap-3 sm:grid-cols-4">
          {[
            ["Added", summary.imported],
            ["Matched online", summary.matched],
            ["Extra viewings", summary.rewatches],
            ["Skipped", summary.skipped],
          ].map(([l, v]) => (
            <li key={l} className="rounded-lg border border-border p-3">
              <p className="text-2xl font-semibold tabular-nums">{v}</p>
              <p className="text-xs text-muted">{l}</p>
            </li>
          ))}
        </ul>
        {runError && <p className="text-sm text-danger">{runError}</p>}
        {summary.failed.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer">{summary.failed.length} rows failed</summary>
            <ul className="mt-2 space-y-1 text-muted">
              {summary.failed.map((f) => <li key={f.line}>Line {f.line}: {f.title} ({f.error})</li>)}
            </ul>
          </details>
        )}
        <p className="text-sm text-muted">Titles that couldn&apos;t be matched to TMDB, AniList or Open Library were added as manual entries, which you can edit from their page.</p>
        <div className="flex gap-2">
          <Button asChild><Link href="/library">Open library</Link></Button>
          <Button variant="secondary" onClick={() => { setSummary(null); setRows(null); setText(null); setFileName(null); setProgress(null); }}>Import another file</Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">1. Choose where it&apos;s from</h2>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Import format">
          {FORMATS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="radio"
              aria-checked={format === f.key}
              onClick={() => { setFormat(f.key); setRows(null); setText(null); setFileName(null); setParseError(null); }}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${format === f.key ? "border-accent bg-accent text-accent-foreground" : "border-border hover:bg-surface-raised"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted">{meta.help}</p>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm hover:bg-surface-raised">
          <FileUp className="size-6 text-accent" aria-hidden />
          <span>{fileName ?? `Choose a ${meta.accept.replaceAll(",", " or ")} file`}</span>
          <input type="file" accept={meta.accept} className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {parseError && <p className="text-sm text-danger" role="alert">{parseError}</p>}
      </Card>

      {format === "generic" && text && (
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">2. Match columns</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {GENERIC_FIELDS.map((f) => (
              <Field key={f} label={f === "date" ? "Date watched or read" : f[0]!.toUpperCase() + f.slice(1)} htmlFor={`map-${f}`}>
                <Select id={`map-${f}`} value={mapping[f] ?? ""} onChange={(e) => setMapping({ ...mapping, [f]: e.target.value || undefined })}>
                  <option value="">{f === "title" ? "Choose a column" : "Not in this file"}</option>
                  {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </Select>
              </Field>
            ))}
            <Field label="Type when not given" htmlFor="default-type">
              <Select id="default-type" value={defaultType} onChange={(e) => setDefaultType(e.target.value as MediaType)}>
                {MEDIA_TYPES.map((t) => <option key={t} value={t}>{MEDIA_TYPE_META[t].label}</option>)}
              </Select>
            </Field>
            <Field label="Rating scale" htmlFor="rating-scale">
              <Select id="rating-scale" value={ratingScale} onChange={(e) => setRatingScale(Number(e.target.value) as 5 | 10)}>
                <option value={10}>Out of 10</option>
                <option value={5}>Out of 5</option>
              </Select>
            </Field>
          </div>
          <Button type="button" variant="secondary" onClick={() => buildPreview(text, "generic")}>Preview</Button>
        </Card>
      )}

      {rows && (
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">{format === "generic" ? "3" : "2"}. Check the preview</h2>
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge>{counts.total} rows</Badge>
            {counts.errors > 0 && <Badge className="text-danger">{counts.errors} with problems (won&apos;t import)</Badge>}
            {counts.library > 0 && <Badge>{counts.library} already in your library</Badge>}
            {counts.file > 0 && <Badge>{counts.file} repeated in the file</Badge>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={skipLibraryDupes} onChange={(e) => setSkipLibraryDupes(e.target.checked)} className="mt-0.5 accent-[var(--accent)]" />
              <span>Skip titles already in my library<span className="block text-xs text-muted">Your existing data is never overwritten. Movie diary rows for titles you have are added as extra viewings when unticked.</span></span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={matchOnline} onChange={(e) => setMatchOnline(e.target.checked)} className="mt-0.5 accent-[var(--accent)]" />
              <span>Match titles online<span className="block text-xs text-muted">Links rows to TMDB, AniList or book sources for posters and runtimes. Slower; unmatched rows become manual entries.</span></span>
            </label>
            <Field label="Imported reviews are" htmlFor="review-vis">
              <Select id="review-vis" value={reviewVisibility} onChange={(e) => setReviewVisibility(e.target.value as "public" | "private")}>
                <option value="private">Private</option>
                <option value="public">Public</option>
              </Select>
            </Field>
          </div>
          <div className="flex gap-1 text-sm" role="tablist">
            {(["all", "errors", "duplicates"] as const).map((f) => (
              <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={`rounded-md px-2.5 py-1 ${filter === f ? "bg-surface-raised font-medium" : "text-muted hover:text-foreground"}`}>
                {f === "all" ? "All" : f === "errors" ? "Problems" : "Duplicates"}
              </button>
            ))}
          </div>
          <div className="max-h-[28rem] overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-surface text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Line</th>
                  <th className="px-3 py-2 font-medium">Title</th>
                  <th className="px-3 py-2 font-medium">Type</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Rating</th>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.slice(0, 500).map((r) => (
                  <tr key={r.line} className={r.errors.length ? "text-danger" : undefined}>
                    <td className="px-3 py-1.5 tabular-nums text-muted">{r.line}</td>
                    <td className="px-3 py-1.5">{r.title || "—"}{r.year ? <span className="text-muted"> ({r.year})</span> : null}</td>
                    <td className="px-3 py-1.5">{MEDIA_TYPE_META[r.type].label}</td>
                    <td className="px-3 py-1.5">{statusLabel(r.status, r.type)}{r.progress ? <span className="text-muted"> · {r.progress}{r.total ? `/${r.total}` : ""}</span> : null}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.rating ?? "—"}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.watchedOn ?? r.completedOn ?? r.startedOn ?? "—"}</td>
                    <td className="px-3 py-1.5 text-xs">
                      {r.errors.length > 0 && <span className="inline-flex items-center gap-1"><AlertTriangle className="size-3" aria-hidden />{r.errors.join("; ")}</span>}
                      {r.duplicate === "library" && <span className="text-muted">In library{skipLibraryDupes ? ", skipped" : ""}</span>}
                      {r.duplicate === "file" && <span className="text-muted">{r.type === "movie" && r.watchedOn ? "Another viewing" : "Repeated, skipped"}</span>}
                      {r.rewatch && !r.duplicate && <span className="text-muted">Rewatch</span>}
                      {r.review && <span className="text-muted"> · Review</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length > 500 && <p className="px-3 py-2 text-xs text-muted">Showing the first 500 of {shown.length} rows. All of them will be imported.</p>}
          </div>
          {progress ? (
            <div className="space-y-1.5">
              <ProgressBar value={progress.total ? (progress.done / progress.total) * 100 : 100} label="Import progress" />
              <p className="text-xs text-muted">Importing {progress.done} of {progress.total}… keep this page open.</p>
            </div>
          ) : (
            <Button type="button" onClick={run} disabled={toImport.length === 0}>
              Import {toImport.length} {toImport.length === 1 ? "row" : "rows"}
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
