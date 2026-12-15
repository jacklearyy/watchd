"use client";

import { useState, useTransition } from "react";
import { loadSample } from "@/actions/data";
import { Button } from "@/components/ui/button";

export function LoadSampleButton() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button variant="ghost" disabled={pending} onClick={() => start(async () => setError((await loadSample()).error ?? null))}>
        {pending ? "Loading sample data" : "Explore with sample data"}
      </Button>
      {error && <p role="alert" className="basis-full text-sm text-red-400">{error}</p>}
    </>
  );
}
