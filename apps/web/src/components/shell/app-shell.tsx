"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { NAV_ITEMS, isActive } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { GlobalSearch } from "./global-search";
import { ThemeToggle } from "./theme-toggle";

const STORAGE_KEY = "watchd:sidebar-collapsed";
const EVENT = "watchd:sidebar";

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function AppShell({ children, userSlot }: { children: ReactNode; userSlot?: ReactNode }) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(STORAGE_KEY) === "1",
    () => false,
  );

  function toggle() {
    localStorage.setItem(STORAGE_KEY, collapsed ? "0" : "1");
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <div className="flex min-h-dvh">
      {/* Desktop and tablet sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 md:flex",
          collapsed ? "w-16" : "w-60",
        )}
        aria-label="Main navigation"
      >
        <div className="flex h-14 items-center justify-between px-3">
          {!collapsed && (
            <Link href="/" className="px-2 text-lg font-semibold tracking-tight">
              watchd<span className="text-accent">.</span>
            </Link>
          )}
          <button
            type="button"
            onClick={toggle}
            className="rounded-lg p-2 text-muted hover:bg-surface-raised hover:text-foreground"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-2">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-surface-raised font-medium text-foreground"
                    : "text-muted hover:bg-surface-raised hover:text-foreground",
                  collapsed && "justify-center px-0",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active && "text-accent")} aria-hidden />
                {!collapsed && <span>{label}</span>}
              </Link>
            );
          })}
        </nav>
        <div className={cn("border-t border-border p-2", collapsed && "flex justify-center")}>
          <ThemeToggle compact={collapsed} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur md:px-6">
          <Link href="/" className="text-lg font-semibold tracking-tight md:hidden">
            watchd<span className="text-accent">.</span>
          </Link>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-2">{userSlot}</div>
        </header>
        <main className="flex-1 px-4 pb-24 pt-6 md:px-6 md:pb-10">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-surface/95 backdrop-blur md:hidden"
      >
        {NAV_ITEMS.filter((n) => n.primary).map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 py-2 text-[11px]",
                active ? "text-accent" : "text-muted",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label.replace("My ", "")}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
