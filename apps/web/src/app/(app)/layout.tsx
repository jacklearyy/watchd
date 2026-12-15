import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { AccentScope } from "@/components/shell/accent-scope";
import { UserMenu } from "@/components/shell/user-menu";
import { SetupBanner } from "@/components/shell/setup-banner";
import { TimezoneCookie } from "@/components/providers/timezone-cookie";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <AccentScope>
        <TimezoneCookie />
        <AppShell userSlot={<UserMenu />}>
          <SetupBanner />
          {children}
        </AppShell>
      </AccentScope>
    </Suspense>
  );
}
