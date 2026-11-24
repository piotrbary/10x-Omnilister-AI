import { useCallback, useEffect, useState } from "react";
import { moderatorActions, REPORT_REASON_LABELS } from "@/lib/style-moderation";
import type { QueueItem, QueueResponse, QueueStatus } from "@/lib/moderation-queue";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Tabs } from "@/components/ui/tabs";
import { DecisionDialog, type DecisionAction, type DecisionOutcome } from "./DecisionDialog";

// US-03 (#16) moderation queue + US-04 (#17) decisions (hide / restore).
// Everything user-supplied (name, prompt, comments) is rendered as React text —
// never as HTML — so a prompt like <img onerror=…> shows up literally.

const TABS: { status: QueueStatus; label: string }[] = [
  { status: "under_review", label: "Do przeglądu" },
  { status: "hidden", label: "Ukryte" },
];

const STATUS_BADGE: Record<QueueStatus, { label: string; tone: BadgeTone }> = {
  under_review: { label: "Do przeglądu", tone: "warning" },
  hidden: { label: "Ukryty", tone: "danger" },
};

const CATEGORY_LABELS: Record<QueueItem["category"], string> = {
  car: "Samochód",
  "real-estate": "Nieruchomość",
  item: "Przedmiot",
};

const dateFormat = new Intl.DateTimeFormat("pl-PL", { dateStyle: "short", timeStyle: "short" });

interface TabState {
  items: QueueItem[];
  nextOffset: number | null;
}

export function ModerationQueue() {
  const [active, setActive] = useState<QueueStatus>("under_review");
  const [tabs, setTabs] = useState<Partial<Record<QueueStatus, TabState>>>({});
  const [loading, setLoading] = useState(true); // the first tab loads on mount
  const [error, setError] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ item: QueueItem; action: DecisionAction } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Only sets state after the request settles (no synchronous setState in the effect).
  const fetchPage = useCallback(async (status: QueueStatus, offset: number) => {
    try {
      const res = await fetch(`/api/moderation/queue?status=${status}&offset=${offset}`);
      if (!res.ok) throw new Error(String(res.status));
      const page = (await res.json()) as QueueResponse;
      setTabs((prev) => ({
        ...prev,
        [status]: {
          items: offset === 0 ? page.items : [...(prev[status]?.items ?? []), ...page.items],
          nextOffset: page.next_offset,
        },
      }));
    } catch {
      setError("Nie udało się wczytać kolejki. Odśwież stronę.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPage("under_review", 0);
  }, [fetchPage]);

  const loadPage = (status: QueueStatus, offset: number) => {
    setLoading(true);
    setError(null);
    void fetchPage(status, offset);
  };

  const selectTab = (status: QueueStatus) => {
    setActive(status);
    if (!tabs[status]) loadPage(status, 0);
  };

  const finishDecision = (outcome: DecisionOutcome) => {
    const target = decision;
    setDecision(null);
    if (!target) return;
    if (outcome === "done") {
      // The item leaves this tab; the other tab is stale now, so it reloads when opened.
      setTabs((prev) => ({
        [active]: prev[active] && {
          ...prev[active],
          items: prev[active].items.filter((i) => i.id !== target.item.id),
        },
      }));
      setNotice(target.action === "hide" ? "Styl został ukryty." : "Styl został przywrócony.");
    } else {
      setTabs({});
      setNotice("Pozycja zmieniła się w międzyczasie");
      loadPage(active, 0);
    }
  };

  const current = tabs[active];

  return (
    <div className="flex flex-col gap-6">
      <Tabs
        label="Status"
        value={active}
        options={TABS.map((tab) => ({ value: tab.status, label: tab.label }))}
        onChange={selectTab}
        className="self-start"
      />

      {notice && (
        <Alert role="status" tone="info">
          {notice}
        </Alert>
      )}

      {error && (
        <Alert role="alert" tone="danger">
          {error}
        </Alert>
      )}

      {current?.items.length === 0 && <EmptyState title="Brak stylów do przejrzenia" />}

      {current && current.items.length > 0 && (
        <div className="flex flex-col gap-4">
          {current.items.map((item) => (
            <QueueCard
              key={item.id}
              item={item}
              onDecide={(action) => {
                setNotice(null);
                setDecision({ item, action });
              }}
            />
          ))}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-6" aria-label="Wczytywanie">
          <span className="border-ds-border border-t-ds-primary size-6 animate-spin rounded-full border-2" />
        </div>
      )}

      {!loading && current?.nextOffset != null && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            loadPage(active, current.nextOffset ?? 0);
          }}
          className="self-center"
        >
          Pokaż kolejne
        </Button>
      )}

      {decision && (
        <DecisionDialog
          item={decision.item}
          action={decision.action}
          onClose={() => {
            setDecision(null);
          }}
          onDone={finishDecision}
        />
      )}
    </div>
  );
}

const ACTION_LABELS: Record<DecisionAction, { label: string; variant: "danger-soft" | "secondary" }> = {
  hide: { label: "Ukryj", variant: "danger-soft" },
  restore: { label: "Przywróć", variant: "secondary" },
};

function QueueCard({ item, onDecide }: { item: QueueItem; onDecide: (action: DecisionAction) => void }) {
  const badge = STATUS_BADGE[item.moderation_status];
  return (
    <Card as="article" aria-label={item.name} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-ds-ink font-semibold">{item.name}</span>
          <span className="text-ds-subtle text-xs">
            {CATEGORY_LABELS[item.category]} · Autor: {item.author_short_id}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={badge.tone}>{badge.label}</Badge>
          <Badge tone="neutral">Zgłoszenia: {item.open_reports}</Badge>
        </div>
      </div>

      {item.description && <p className="text-ds-muted text-xs">{item.description}</p>}

      <pre className="border-ds-border bg-ds-surface text-ds-text max-h-60 overflow-auto rounded-[var(--dt-radius-md)] border p-3 text-xs break-words whitespace-pre-wrap">
        {item.prompt}
      </pre>

      {item.reports.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Zgłoszenia">
          {item.reports.map((report, index) => (
            <li
              key={`${report.created_at}-${index}`}
              className="border-ds-border rounded-[var(--dt-radius-md)] border px-3 py-2 text-sm"
            >
              <div className="flex justify-between gap-2">
                <span className="text-ds-text font-medium">{REPORT_REASON_LABELS[report.reason]}</span>
                <time dateTime={report.created_at} className="text-ds-subtle text-xs">
                  {dateFormat.format(new Date(report.created_at))}
                </time>
              </div>
              {report.comment && <p className="text-ds-muted mt-1 text-xs whitespace-pre-wrap">{report.comment}</p>}
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        {moderatorActions(item.moderation_status).map((action) => (
          <Button
            key={action}
            type="button"
            size="sm"
            variant={ACTION_LABELS[action].variant}
            onClick={() => {
              onDecide(action);
            }}
          >
            {ACTION_LABELS[action].label}
          </Button>
        ))}
      </div>
    </Card>
  );
}
