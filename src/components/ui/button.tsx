import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// ODS Button — Design.md § Components / Button.
// One primary action per view; destructive actions use `danger`; `ghost` for toolbars.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--dt-radius-md)] font-medium transition-colors duration-[var(--dt-motion-fast)] focus-visible:outline-none focus-visible:shadow-ds-focus disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-ds-primary text-ds-on-primary shadow-ds-1 hover:bg-ds-primary-hover",
        secondary: "border border-ds-border-strong bg-ds-canvas text-ds-ink hover:bg-ds-surface",
        ghost: "text-ds-text hover:bg-ds-surface hover:text-ds-ink",
        danger: "bg-ds-danger text-ds-on-primary shadow-ds-1 hover:opacity-90",
        "danger-soft": "border border-ds-danger/30 bg-ds-danger-soft text-ds-danger hover:border-ds-danger/60",
        success: "bg-ds-success text-ds-on-primary shadow-ds-1 hover:opacity-90",
        link: "h-auto px-0 text-ds-primary underline-offset-4 hover:underline",
        /* compatibility aliases (shadcn names) */
        default: "bg-ds-primary text-ds-on-primary shadow-ds-1 hover:bg-ds-primary-hover",
        outline: "border border-ds-border-strong bg-ds-canvas text-ds-ink hover:bg-ds-surface",
        destructive: "bg-ds-danger text-ds-on-primary shadow-ds-1 hover:opacity-90",
      },
      size: {
        sm: "h-8 px-3 text-[13px]",
        md: "h-9 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
        icon: "size-9",
        default: "h-9 px-4 text-sm",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
