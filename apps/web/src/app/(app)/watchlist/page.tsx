import type { Metadata } from "next";
import { ComingInPhase } from "@/components/shell/coming-soon";
export const metadata: Metadata = { title: "Watchlist" };
export default function Page() {
  return <ComingInPhase title="Watchlist" phase={2} description="Priorities, a drag-and-drop queue and estimated time to finish your backlog arrive in Phase 2. Items you mark Plan to Watch or Plan to Read already appear in My Library." />;
}
