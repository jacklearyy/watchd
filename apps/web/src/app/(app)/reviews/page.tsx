import type { Metadata } from "next";
import { ComingInPhase } from "@/components/shell/coming-soon";
export const metadata: Metadata = { title: "Reviews" };
export default function Page() {
  return <ComingInPhase title="Reviews" phase={2} description="Ratings from 1 to 10 in half points, written reviews and spoiler tags arrive in Phase 2." />;
}
