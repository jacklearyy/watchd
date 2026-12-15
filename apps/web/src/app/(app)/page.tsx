import type { Metadata } from "next";
import { ComingInPhase } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Home" };

export default function HomePage() {
  return (
    <ComingInPhase
      title="Home"
      phase={3}
      description="Your dashboard of totals, watch time, current progress and goals arrives in Phase 3, built only from what you log. For now, search for something and add it to your library."
    />
  );
}
