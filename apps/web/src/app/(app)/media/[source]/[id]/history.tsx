import { MEDIA_TYPE_META, formatDate, type DateFormat, type MediaType } from "@watchd/core";

export interface HistoryEvent {
  id: string;
  kind: string;
  occurred_on: string;
  quantity: number;
  minutes: number | null;
  runtime_source: string | null;
  is_repeat: boolean;
  run: number;
  note: string | null;
  episode: { season_number: number; episode_number: number } | null;
}

export function describeEvent(kind: string, type: MediaType, quantity: number, episode?: HistoryEvent["episode"]): string {
  switch (kind) {
    case "movie_watch":
      return "Watched";
    case "episode_watch":
      return episode ? `Watched S${episode.season_number} E${episode.episode_number}` : "Watched an episode";
    case "chapter_read":
      return `Read ${quantity} chapter${quantity === 1 ? "" : "s"}`;
    case "pages_read":
      return `Read ${quantity} page${quantity === 1 ? "" : "s"}`;
    case "completion":
      return MEDIA_TYPE_META[type].kind === "watch" ? "Finished watching" : "Finished reading";
    default:
      return "Diary note";
  }
}

/** Every logged viewing/reading for this title, newest first. Collapsed when long. */
export function HistoryList({ events, type, dateFormat }: { events: HistoryEvent[]; type: MediaType; dateFormat: DateFormat }) {
  const shown = events.slice(0, 12);
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">Your history</h2>
      <ul className="space-y-1 text-sm">
        {shown.map((e) => (
          <li key={e.id} className="flex flex-wrap gap-x-2">
            <span className="w-28 shrink-0 tabular-nums text-muted">{formatDate(e.occurred_on, dateFormat)}</span>
            <span>{describeEvent(e.kind, type, e.quantity, e.episode)}</span>
            {e.is_repeat && <span className="text-xs text-accent">{MEDIA_TYPE_META[type].kind === "watch" ? "rewatch" : "reread"}</span>}
            {e.minutes != null && e.minutes > 0 && (
              <span className="text-muted">· {e.minutes} min{e.runtime_source === "estimated" ? " (est.)" : ""}</span>
            )}
            {e.note && <span className="w-full pl-28 text-muted">“{e.note}”</span>}
          </li>
        ))}
      </ul>
      {events.length > shown.length && <p className="mt-2 text-xs text-muted">Showing the latest {shown.length} of {events.length}. See everything in your diary.</p>}
    </section>
  );
}
