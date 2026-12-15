import { MEDIA_TYPES, type MediaType } from "./media";

/** Home dashboard sections, in their default order. */
export const DASHBOARD_SECTIONS = {
  stats: "Quick statistics",
  continue: "Continue watching and reading",
  recent: "Recently watched and read",
  upNext: "Up next",
  recommended: "Recommended for you",
  upcoming: "Upcoming releases",
  trending: "Trending and popular",
  activity: "Activity and insights",
  goals: "Goals",
  recentlyAdded: "Recently added to your watchlist",
} as const;
export type DashboardSection = keyof typeof DASHBOARD_SECTIONS;
const SECTION_KEYS = Object.keys(DASHBOARD_SECTIONS) as DashboardSection[];

export interface DashboardPrefs {
  order: DashboardSection[];
  hidden: DashboardSection[];
  density: "comfortable" | "compact";
  autoRotate: boolean;
  /** Media types to feature. Empty means all. */
  types: MediaType[];
}

export const DEFAULT_DASHBOARD_PREFS: DashboardPrefs = { order: SECTION_KEYS, hidden: [], density: "comfortable", autoRotate: true, types: [] };

/**
 * Read stored prefs defensively: unknown keys are dropped and sections added
 * in later versions are appended, so old saved layouts keep working.
 */
export function normaliseDashboardPrefs(raw: unknown): DashboardPrefs {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const sections = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is DashboardSection => SECTION_KEYS.includes(x as DashboardSection)))] : []);
  const order = sections(o.order);
  return {
    order: [...order, ...SECTION_KEYS.filter((k) => !order.includes(k))],
    hidden: sections(o.hidden),
    density: o.density === "compact" ? "compact" : "comfortable",
    autoRotate: o.autoRotate !== false,
    types: Array.isArray(o.types) ? [...new Set(o.types.filter((t): t is MediaType => MEDIA_TYPES.includes(t as MediaType)))] : [],
  };
}

/** Time-of-day greeting for an hour from 0 to 23. */
export function greeting(hour: number): string {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
