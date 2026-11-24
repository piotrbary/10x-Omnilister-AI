import * as React from "react";
import { cn } from "@/lib/utils";

// ODS Dialog shell — Design.md § Components / Dialog. The title is the accessible name,
// Escape closes, and the first form control or button receives focus on open.
interface DialogProps {
  title: string;
  description?: React.ReactNode;
  onClose: () => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
}

const widths = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-2xl" };

export function Dialog({ title, description, onClose, children, footer, size = "md" }: DialogProps) {
  const titleId = React.useId();
  const panel = React.useRef<HTMLDivElement>(null);
  // Latest onClose without re-running the mount effect: a parent re-render with a new
  // inline handler must not move focus back to the first control.
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    panel.current?.querySelector<HTMLElement>("input, textarea, select, button")?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="bg-ds-ink/40 fixed inset-0 z-[var(--dt-z-dialog)] flex items-center justify-center p-4">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "border-ds-border bg-ds-canvas text-ds-text shadow-ds-3 w-full rounded-[var(--dt-radius-lg)] border p-6",
          widths[size],
        )}
      >
        <h2 id={titleId} className="text-ds-ink text-lg font-semibold">
          {title}
        </h2>
        {description && <div className="text-ds-muted mt-1 mb-4 text-sm">{description}</div>}
        {children}
        {footer && <div className="mt-5 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}
