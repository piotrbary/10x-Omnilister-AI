import { useCallback, useEffect, useState } from "react";
import { moderatorActions, REPORT_REASON_LABELS } from "@/lib/style-moderation";
import type { QueueItem, QueueResponse, QueueStatus } from "@/lib/moderation-queue";
import { DecisionDialog, type DecisionAction, type DecisionOutcome } from "./DecisionDialog";

// US-03 (#16) moderation queue + US-04 (#17) decisions (hide / restore).
// Everything user-supplied (name, prompt, comments) is rendered as React text —
// never as HTML — so a prompt like <img onerror=…> shows up literally.

const TABS: { status: QueueStatus; label: string }[] = [
  { status: "under_review", label: "Do przeglądu" },
  { status: "hidden", label: "Ukryte" },
];

const STATUS_BADGE: Record<QueueStatus, { label: string; className: string }> = {
  under_review: { label: "Do przeglądu", className: "bg-amber-500/20 text-amber-300" },
  hidden: { label: "Ukryty", className: "bg-red-500/20 text-red-300" },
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
      <div
        role="tablist"
        aria-label="Status"
        className="flex self-start rounded-xl border border-white/10 bg-white/5 p-1"
      >
        {TABS.map((tab) => (
          <button
            key={tab.status}
            type="button"
            role="tab"
            aria-selected={active === tab.status}
            onClick={() => {
              selectTab(tab.status);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              active === tab.status ? "bg-purple-600/40 text-white" : "text-white/50 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/70">
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {error}
        </p>
      )}

      {current?.items.length === 0 && (
        <div className="rounded-2xl border border-white/10 bg-white/5 py-12 text-center">
          <p className="text-sm text-white/50">Brak stylów do przejrzenia</p>
        </div>
      )}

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
          <span className="size-6 animate-spin rounded-full border-2 border-white/20 border-t-purple-400" />
        </div>
      )}

      {!loading && current?.nextOffset != null && (
        <button
          type="button"
          onClick={() => {
            loadPage(active, current.nextOffset ?? 0);
          }}
          className="self-center rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 hover:text-white"
        >
          Pokaż kolejne
        </button>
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

const ACTION_LABELS: Record<DecisionAction, { label: string; className: string }> = {
  hide: { label: "Ukryj", className: "border-red-500/40 text-red-300 hover:bg-red-500/10" },
  restore: { label: "Przywróć", className: "border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10" },
};

function QueueCard({ item, onDecide }: { item: QueueItem; onDecide: (action: DecisionAction) => void }) {
  const badge = STATUS_BADGE[item.moderation_status];
  return (
    <article aria-label={item.name} className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <span className="font-medium text-white">{item.name}</span>
          <span className="text-xs text-white/50">
            {CATEGORY_LABELS[item.category]} · Autor: {item.author_short_id}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs ${badge.className}`}>{badge.label}</span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/70">
            Zgłoszenia: {item.open_reports}
          </span>
        </div>
      </div>

      {item.description && <p className="text-xs text-white/50">{item.description}</p>}

      <pre className="max-h-60 overflow-auto rounded-lg bg-black/30 p-3 text-xs break-words whitespace-pre-wrap text-white/80">
        {item.prompt}
      </pre>

      {item.reports.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Zgłoszenia">
          {item.reports.map((report, index) => (
            <li key={`${report.created_at}-${index}`} className="rounded-lg border border-white/10 px-3 py-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-white/80">{REPORT_REASON_LABELS[report.reason]}</span>
                <time dateTime={report.created_at} className="text-xs text-white/40">
                  {dateFormat.format(new Date(report.created_at))}
                </time>
              </div>
              {report.comment && <p className="mt-1 text-xs whitespace-pre-wrap text-white/60">{report.comment}</p>}
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        {moderatorActions(item.moderation_status).map((action) => (
          <button
            key={action}
            type="button"
            onClick={() => {
              onDecide(action);
            }}
            className={`rounded-lg border px-3 py-1 text-sm transition-colors ${ACTION_LABELS[action].className}`}
          >
            {ACTION_LABELS[action].label}
          </button>
        ))}
      </div>
    </article>
  );
}
