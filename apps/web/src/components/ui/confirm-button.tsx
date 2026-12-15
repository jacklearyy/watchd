"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "./button";

/** Two-step button for destructive actions: first click asks, second click confirms. */
export function ConfirmButton({ onConfirm, children, confirmLabel = "Click again to confirm", ...props }: Omit<ButtonProps, "onClick"> & { onConfirm: () => void; children: ReactNode; confirmLabel?: string }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(t);
  }, [asking]);
  return (
    <Button
      type="button"
      {...props}
      variant={asking ? "danger" : props.variant}
      onClick={() => {
        if (asking) {
          setAsking(false);
          onConfirm();
        } else setAsking(true);
      }}
    >
      {asking ? confirmLabel : children}
    </Button>
  );
}
