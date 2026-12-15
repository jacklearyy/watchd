import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { UserMenu } from "@/components/shell/user-menu";
import { SetupBanner } from "@/components/shell/setup-banner";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <AppShell userSlot={<UserMenu />}>
        <SetupBanner />
        {children}
      </AppShell>
    </Suspense>
  );
}
