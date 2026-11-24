import { cn } from "@/lib/utils";

// ODS Tabs (segmented control) — Design.md § Components / Tabs.
// role=tablist / role=tab / aria-selected; the accessible name comes from `label`.
interface TabsProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}

export function Tabs<T extends string>({ label, value, options, onChange, className }: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "border-ds-border bg-ds-surface inline-flex gap-1 rounded-[var(--dt-radius-md)] border p-1",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => {
              onChange(option.value);
            }}
            className={cn(
              "focus-visible:shadow-ds-focus rounded-[var(--dt-radius-sm)] px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none",
              selected ? "bg-ds-canvas text-ds-ink shadow-ds-1" : "text-ds-muted hover:text-ds-ink",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
