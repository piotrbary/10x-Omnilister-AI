import * as React from "react";

// ODS PageHeader — Design.md § Patterns / Page layout. Exactly one h1 per page.
export function PageHeader({
  title,
  back,
  description,
  actions,
}: {
  title: string;
  back?: { href: string; label: string };
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {back && (
          <a href={back.href} className="text-ds-muted hover:text-ds-ink mb-2 inline-block text-sm">
            ← {back.label}
          </a>
        )}
        <h1 className="text-ds-ink text-3xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-ds-muted mt-1 text-sm">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}
