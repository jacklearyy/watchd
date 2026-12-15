import * as React from "react";
import { cn } from "@/lib/utils";

const field = "w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(field, "h-9", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(field, "py-2 leading-relaxed", className)} {...props} />;
}

export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function FormMessage({ state }: { state: { error?: string; ok?: boolean } | undefined; okText?: string }) {
  if (!state) return null;
  return (
    <p role="status" aria-live="polite" className={cn("text-sm", state.error ? "text-danger" : "text-muted")}>
      {state.error ?? (state.ok ? "Saved" : "")}
    </p>
  );
}
