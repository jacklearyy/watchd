"use client";

import { Plus } from "lucide-react";
import { useTransition } from "react";
import { quickIncrement } from "@/actions/library";
import { Button } from "@/components/ui/button";

export function IncrementButton({ entryId, label, amount = 1, disabled }: { entryId: string; label: string; amount?: number; disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="secondary" disabled={pending || disabled} onClick={() => start(async () => void (await quickIncrement(entryId, amount)))} aria-label={label} title={label}>
      <Plus aria-hidden /> {pending ? "…" : amount === 1 ? "1" : amount}
    </Button>
  );
}
