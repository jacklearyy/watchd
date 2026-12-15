import { addDays, formatDate, startOfWeek, type ISODate } from "@watchd/core";
import { cn } from "@/lib/utils";

/** GitHub-style activity heatmap for the last 53 weeks, one accent hue light → dark. */
export function ActivityHeatmap({ counts, today, weekStartsOn = 1 }: { counts: Map<ISODate, number>; today: ISODate; weekStartsOn?: 0 | 1 }) {
  const start = startOfWeek(addDays(today, -7 * 52), weekStartsOn);
  const days: ISODate[] = [];
  for (let d = start; d <= today; d = addDays(d, 1)) days.push(d);
  const max = Math.max(1, ...days.map((d) => counts.get(d) ?? 0));
  const weeks: ISODate[][] = [];
  days.forEach((d, i) => {
    (weeks[Math.floor(i / 7)] ??= []).push(d);
  });
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const opacity = ["", "opacity-30", "opacity-55", "opacity-80", "opacity-100"];
  const total = days.reduce((a, d) => a + (counts.get(d) ?? 0), 0);
  return (
    <figure aria-label={`Activity heatmap: ${total} entries in the last year`}>
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-[3px]">
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-col gap-[3px]">
              {w.map((d) => {
                const n = counts.get(d) ?? 0;
                return (
                  <div key={d} title={`${formatDate(d)}: ${n} ${n === 1 ? "entry" : "entries"}`} className="relative size-[11px] rounded-[3px] bg-surface-raised">
                    {n > 0 && <div className={cn("absolute inset-0 rounded-[3px] bg-accent", opacity[level(n)])} />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-2 flex items-center justify-between text-xs text-muted">
        <span>{total.toLocaleString("en-AU")} diary entries in the last year</span>
        <span className="flex items-center gap-1" aria-hidden>
          Less
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className="relative size-[11px] rounded-[3px] bg-surface-raised">
              {l > 0 && <span className={cn("absolute inset-0 rounded-[3px] bg-accent", opacity[l])} />}
            </span>
          ))}
          More
        </span>
      </figcaption>
    </figure>
  );
}
