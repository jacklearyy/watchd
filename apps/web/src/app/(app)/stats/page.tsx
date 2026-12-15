import type { Metadata } from "next";
import { ComingInPhase } from "@/components/shell/coming-soon";
export const metadata: Metadata = { title: "Statistics" };
export default function Page() {
  return <ComingInPhase title="Statistics" phase={3} description="Watch time, reading totals, rating distribution and habits arrive in Phase 3, calculated only from your own logged data." />;
}
