import type { Metadata } from "next";
import { ComingInPhase } from "@/components/shell/coming-soon";
export const metadata: Metadata = { title: "Favourites" };
export default function Page() {
  return <ComingInPhase title="Favourites" phase={3} description="Pick and reorder your top five in each category, including songs, albums and artists, in Phase 3." />;
}
