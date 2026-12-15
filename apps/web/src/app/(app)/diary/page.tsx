import type { Metadata } from "next";
import { ComingInPhase } from "@/components/shell/coming-soon";
export const metadata: Metadata = { title: "Diary" };
export default function Page() {
  return <ComingInPhase title="Diary" phase={3} description="A dated log of everything you watch and read, with calendar, timeline and heatmap views, arrives in Phase 3." />;
}
