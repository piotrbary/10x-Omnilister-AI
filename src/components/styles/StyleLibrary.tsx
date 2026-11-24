import { useState } from "react";
import type { ObjectCategory } from "@/lib/config";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { ReportStyleDialog, type ReportOutcome } from "./ReportStyleDialog";

interface LibraryStyle {
  id: string;
  name: string;
  category: string;
  description: string | null;
  is_public: boolean;
  usage_count: number;
  is_mine: boolean;
  is_system: boolean;
  reported_by_me: boolean;
  moderation_status?: "active" | "under_review" | "hidden";
  created_at: string;
}

type CategoryCache = Partial<Record<ObjectCategory, LibraryStyle[]>>;

const CATEGORIES: ObjectCategory[] = ["car", "real-estate", "item"];
const CATEGORY_LABELS: Record<ObjectCategory, string> = {
  car: "Car",
  "real-estate": "Real Estate",
  item: "Item",
};

export function StyleLibrary() {
  const [activeCategory, setActiveCategory] = useState<ObjectCategory>("car");
  const [cache, setCache] = useState<CategoryCache>({});
  const [loading, setLoading] = useState<ObjectCategory | null>("car");
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState<Record<string, boolean>>({});
  const [reportTarget, setReportTarget] = useState<LibraryStyle | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Fetch on mount for default tab
  useState(() => {
    void fetchCategory("car");
  });

  async function fetchCategory(category: ObjectCategory, force = false) {
    if (!force && cache[category] !== undefined) return;
    setLoading(category);
    setError(null);
    try {
      const res = await fetch(`/api/styles?category=${category}&public_only=true`);
      if (!res.ok) throw new Error("Failed to load styles");
      const data = (await res.json()) as { styles: LibraryStyle[] };
      setCache((prev) => ({ ...prev, [category]: data.styles }));
    } catch {
      setError("Could not load styles — please refresh");
    } finally {
      setLoading(null);
    }
  }

  function handleTabChange(category: ObjectCategory) {
    setActiveCategory(category);
    void fetchCategory(category);
  }

  function handleReportDone(outcome: ReportOutcome) {
    const target = reportTarget;
    setReportTarget(null);
    if (!target) return;
    if (outcome === "reported") {
      setReported((prev) => ({ ...prev, [target.id]: true }));
      setNotice("Dziękujemy — zgłoszenie trafiło do moderacji.");
    } else {
      setNotice("Ten styl nie jest już dostępny.");
      void fetchCategory(activeCategory, true);
    }
  }

  const styles = cache[activeCategory];
  const isLoading = loading === activeCategory;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="border-ds-border bg-ds-surface inline-flex gap-1 rounded-[var(--dt-radius-md)] border p-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                handleTabChange(cat);
              }}
              className={cn(
                "focus-visible:shadow-ds-focus rounded-[var(--dt-radius-sm)] px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none",
                activeCategory === cat ? "bg-ds-canvas text-ds-ink shadow-ds-1" : "text-ds-muted hover:text-ds-ink",
              )}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
        <Button asChild variant="primary">
          <a href="/styles/new">Create a style →</a>
        </Button>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <span className="border-ds-border border-t-ds-primary size-6 animate-spin rounded-full border-2" />
        </div>
      )}

      {notice && (
        <Alert role="status" tone="info">
          {notice}
        </Alert>
      )}

      {error && !isLoading && (
        <p className="border-ds-danger/25 bg-ds-danger-soft text-ds-danger rounded-[var(--dt-radius-md)] border px-4 py-3 text-sm">
          {error}
        </p>
      )}

      {!isLoading && styles?.length === 0 && (
        <EmptyState
          title="No public styles for this category yet."
          action={
            <a href="/styles/new" className="text-ds-primary text-sm font-medium hover:underline">
              Create the first one →
            </a>
          }
        />
      )}

      {!isLoading && styles !== undefined && styles.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {styles.map((style) => {
            const isReported = reported[style.id] ?? style.reported_by_me;
            return (
              <Card key={style.id} as="article" aria-label={style.name} className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-ds-ink font-semibold">{style.name}</span>
                  <Badge tone="neutral" className="shrink-0">
                    {style.usage_count}×
                  </Badge>
                </div>

                {style.description && <p className="text-ds-muted text-xs">{style.description}</p>}

                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="outline">{CATEGORY_LABELS[style.category as ObjectCategory]}</Badge>
                  {style.is_mine && <Badge tone="brand">My style</Badge>}
                  {style.is_mine && style.moderation_status === "hidden" && (
                    <Badge tone="danger">Ukryty przez moderatora</Badge>
                  )}
                  {isReported && <Badge tone="warning">Zgłoszono</Badge>}
                </div>

                {!style.is_mine && !style.is_system && !isReported && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setNotice(null);
                      setReportTarget(style);
                    }}
                    className="hover:text-ds-danger self-start"
                  >
                    Zgłoś
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {reportTarget && (
        <ReportStyleDialog
          styleId={reportTarget.id}
          styleName={reportTarget.name}
          onClose={() => {
            setReportTarget(null);
          }}
          onDone={handleReportDone}
        />
      )}
    </div>
  );
}
