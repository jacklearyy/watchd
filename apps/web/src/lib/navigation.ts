import {
  BarChart3,
  BookMarked,
  Compass,
  Heart,
  Home,
  Library,
  ListOrdered,
  Target,
  NotebookPen,
  Settings,
  Star,
  User,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Roadmap phase in which the section becomes functional. */
  phase: number;
  /** Shown in the mobile bottom bar. */
  primary?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: Home, phase: 3, primary: true },
  { href: "/discover", label: "Discover", icon: Compass, phase: 1, primary: true },
  { href: "/library", label: "My Library", icon: Library, phase: 1, primary: true },
  { href: "/watchlist", label: "Watchlist", icon: BookMarked, phase: 2, primary: true },
  { href: "/diary", label: "Diary", icon: NotebookPen, phase: 3 },
  { href: "/reviews", label: "Reviews", icon: Star, phase: 2 },
  { href: "/stats", label: "Statistics", icon: BarChart3, phase: 3 },
  { href: "/favourites", label: "Favourites", icon: Heart, phase: 3 },
  { href: "/lists", label: "Lists", icon: ListOrdered, phase: 3 },
  { href: "/goals", label: "Goals", icon: Target, phase: 3 },
  { href: "/profile", label: "Profile", icon: User, phase: 1, primary: true },
  { href: "/settings", label: "Settings", icon: Settings, phase: 1 },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
