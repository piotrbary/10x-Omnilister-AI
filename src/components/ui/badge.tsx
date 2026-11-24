import * as React from "react";
import { cn } from "@/lib/utils";

// ODS Badge — Design.md § Components / Badge. Text is always present: colour is never
// the only signal (WCAG 1.4.1).
export type BadgeTone = "neutral" | "brand" | "info" | "success" | "warning" | "danger" | "outline";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-ds-surface text-ds-muted border border-ds-border",
  brand: "bg-ds-primary-soft text-ds-primary",
  info: "bg-ds-info-soft text-ds-info",
  success: "bg-ds-success-soft text-ds-success",
  warning: "bg-ds-warning-soft text-ds-warning",
  danger: "bg-ds-danger-soft text-ds-danger",
  outline: "border border-ds-border-strong text-ds-text",
};

export function Badge({
  tone = "neutral",
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[var(--dt-radius-full)] px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
