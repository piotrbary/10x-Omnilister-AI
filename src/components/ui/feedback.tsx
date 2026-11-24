import * as React from "react";
import { cn } from "@/lib/utils";

// ODS feedback primitives — Design.md § Components / Spinner, EmptyState.

export function Spinner({ label = "Wczytywanie", className }: { label?: string; className?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-flex", className)}>
      <span className="border-ds-border border-t-ds-primary size-5 animate-spin rounded-full border-2" />
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-ds-border-strong bg-ds-canvas rounded-[var(--dt-radius-lg)] border border-dashed px-6 py-12 text-center",
        className,
      )}
    >
      <p className="text-ds-ink text-sm font-medium">{title}</p>
      {description && <p className="text-ds-muted mt-1 text-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
