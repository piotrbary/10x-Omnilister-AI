import * as React from "react";
import { cn } from "@/lib/utils";

// ODS Alert — Design.md § Components / Alert. info/success announce politely
// (role="status"); warning/danger interrupt (role="alert"). Pass `role` to override.
type Tone = "info" | "success" | "warning" | "danger";

const tones: Record<Tone, string> = {
  info: "bg-ds-info-soft text-ds-info border-ds-info/20",
  success: "bg-ds-success-soft text-ds-success border-ds-success/20",
  warning: "bg-ds-warning-soft text-ds-warning border-ds-warning/25",
  danger: "bg-ds-danger-soft text-ds-danger border-ds-danger/25",
};

export interface AlertProps extends React.HTMLAttributes<HTMLParagraphElement> {
  tone?: Tone;
  role?: string;
  className?: string;
}

export function Alert({ tone = "info", className, role, ...props }: AlertProps) {
  return (
    <p
      role={role ?? (tone === "warning" || tone === "danger" ? "alert" : "status")}
      className={cn("rounded-[var(--dt-radius-md)] border px-4 py-3 text-sm", tones[tone], className)}
      {...props}
    />
  );
}
