import * as React from "react";
import { cn } from "@/lib/utils";

// ODS Card — Design.md § Components / Card. Use as="article" + aria-label for list items.
type CardProps = React.HTMLAttributes<HTMLElement> & {
  as?: "div" | "article" | "section" | "li";
  /** raised = white card with shadow (default); flat = surface well; interactive = hover lift */
  tone?: "raised" | "flat" | "interactive";
  padding?: "none" | "sm" | "md" | "lg";
};

const tones = {
  raised: "bg-ds-canvas border border-ds-border shadow-ds-1",
  flat: "bg-ds-surface border border-ds-border",
  interactive:
    "bg-ds-canvas border border-ds-border shadow-ds-1 transition-shadow duration-[var(--dt-motion-base)] hover:shadow-ds-2",
};
const paddings = { none: "", sm: "p-3", md: "p-4", lg: "p-6" };

export function Card({ as: Tag = "div", tone = "raised", padding = "md", className, ...props }: CardProps) {
  return <Tag className={cn("rounded-[var(--dt-radius-lg)]", tones[tone], paddings[padding], className)} {...props} />;
}
