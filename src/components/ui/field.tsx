import * as React from "react";
import { cn } from "@/lib/utils";

// ODS form controls — Design.md § Components / Inputs. Always pair a control with
// <Label htmlFor>; errors use FieldError (role="alert") and aria-invalid on the control.
interface WithClassName {
  className?: string;
}
type LabelProps = React.LabelHTMLAttributes<HTMLLabelElement> & WithClassName;
type InputProps = React.InputHTMLAttributes<HTMLInputElement> & WithClassName;
type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & WithClassName;
type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & WithClassName;
type TextProps = React.HTMLAttributes<HTMLParagraphElement> & WithClassName;

const control =
  "w-full rounded-[var(--dt-radius-md)] border border-ds-border-strong bg-ds-canvas px-3 py-2 text-sm text-ds-ink placeholder:text-ds-subtle transition-colors focus-visible:border-ds-primary focus-visible:outline-none focus-visible:shadow-ds-focus disabled:cursor-not-allowed disabled:bg-ds-surface disabled:text-ds-disabled aria-invalid:border-ds-danger";

export function Label({ className, ...props }: LabelProps) {
  return <label className={cn("text-ds-ink mb-1 block text-sm font-medium", className)} {...props} />;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(control, "h-9", className)} {...props} />;
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, ...props },
  ref,
) {
  return <textarea ref={ref} className={cn(control, "min-h-20", className)} {...props} />;
});

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select({ className, ...props }, ref) {
  return <select ref={ref} className={cn(control, "h-9", className)} {...props} />;
});

export function FieldHint({ className, ...props }: TextProps) {
  return <p className={cn("text-ds-subtle mt-1 text-xs", className)} {...props} />;
}

export function FieldError({ className, ...props }: TextProps) {
  return <p role="alert" className={cn("text-ds-danger mt-1 text-xs", className)} {...props} />;
}
