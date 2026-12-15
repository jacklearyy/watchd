import { Hammer } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

/** Honest placeholder for sections scheduled in a later roadmap phase. */
export function ComingInPhase({ title, phase, description }: { title: string; phase: number; description: string }) {
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h1>
      <EmptyState icon={Hammer} title={`Coming in Phase ${phase}`} description={description} />
    </div>
  );
}
