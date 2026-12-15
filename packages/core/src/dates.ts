/**
 * Date helpers that work on plain `yyyy-mm-dd` strings in the user's local
 * calendar, so diary days never shift across time zones.
 */
export type ISODate = string;

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = parseISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  const ms = parseISODate(b).getTime() - parseISODate(a).getTime();
  return Math.round(ms / 86_400_000);
}

/** Start of the week containing `s`. weekStartsOn: 0 = Sunday, 1 = Monday. */
export function startOfWeek(s: ISODate, weekStartsOn: 0 | 1 = 1): ISODate {
  const d = parseISODate(s);
  const diff = (d.getDay() - weekStartsOn + 7) % 7;
  return addDays(s, -diff);
}

export function startOfMonth(s: ISODate): ISODate {
  return `${s.slice(0, 7)}-01`;
}

export function endOfMonth(s: ISODate): ISODate {
  const d = parseISODate(startOfMonth(s));
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return toISODate(d);
}

export type PeriodKey = "week" | "month" | "year" | "all" | "custom" | `year-${number}`;

export interface DateRange {
  from: ISODate | null; // null = unbounded
  to: ISODate | null;
}

/** Resolve a statistics period to a date range relative to `today`. */
export function periodRange(period: PeriodKey, today: ISODate, custom?: DateRange, weekStartsOn: 0 | 1 = 1): DateRange {
  if (period === "week") return { from: startOfWeek(today, weekStartsOn), to: today };
  if (period === "month") return { from: startOfMonth(today), to: today };
  if (period === "year") return { from: `${today.slice(0, 4)}-01-01`, to: today };
  if (period === "custom") return custom ?? { from: null, to: null };
  if (period.startsWith("year-")) {
    const y = period.slice(5);
    return { from: `${y}-01-01`, to: `${y}-12-31` };
  }
  return { from: null, to: null };
}

export function inRange(date: ISODate | null | undefined, r: DateRange): boolean {
  if (!date) return false;
  const d = date.slice(0, 10);
  return (r.from == null || d >= r.from) && (r.to == null || d <= r.to);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export type DateFormat = "d MMM yyyy" | "dd/MM/yyyy" | "yyyy-MM-dd" | "MMM d, yyyy";

/** Format a date using one of the user's preferred patterns (Australian default). */
export function formatDate(s: ISODate | null | undefined, format: DateFormat = "d MMM yyyy"): string {
  if (!s) return "";
  const [y, m, d] = s.slice(0, 10).split("-");
  const mi = Number(m) - 1;
  switch (format) {
    case "dd/MM/yyyy":
      return `${d}/${m}/${y}`;
    case "yyyy-MM-dd":
      return `${y}-${m}-${d}`;
    case "MMM d, yyyy":
      return `${MONTHS[mi]} ${Number(d)}, ${y}`;
    default:
      return `${Number(d)} ${MONTHS[mi]} ${y}`;
  }
}

export function monthLabel(yyyyMm: string, long = false): string {
  const [y, m] = yyyyMm.split("-");
  return `${(long ? MONTHS_LONG : MONTHS)[Number(m) - 1]} ${y}`;
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
