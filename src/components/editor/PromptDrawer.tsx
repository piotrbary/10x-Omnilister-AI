import { useEffect, useState } from "react";
import { X, BookmarkPlus, RefreshCw } from "lucide-react";
import type { ObjectCategory } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

interface StyleEntry {
  id: string;
  name: string;
  prompt: string;
  description: string | null;
}

interface PromptDrawerProps {
  open: boolean;
  category: ObjectCategory;
  currentPrompt: string;
  onClose: () => void;
  onApply: (prompt: string) => void;
}

export default function PromptDrawer({ open, category, currentPrompt, onClose, onApply }: PromptDrawerProps) {
  const [styles, setStyles] = useState<StyleEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) void loadStyles();
  }, [open, category]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadStyles() {
    setLoading(true);
    try {
      const res = await fetch(`/api/styles?category=${category}`);
      if (res.ok) {
        const data = (await res.json()) as { styles: StyleEntry[] };
        setStyles(data.styles);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!saveName.trim() || !currentPrompt.trim() || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/styles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: saveName.trim(),
          category,
          prompt: currentPrompt,
          is_public: false,
        }),
      });
      if (res.ok) {
        setSaveName("");
        setShowSaveForm(false);
        void loadStyles();
      }
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const iconButtonClass =
    "flex cursor-pointer rounded-[var(--dt-radius-sm)] p-0.5 text-ds-subtle transition-colors hover:bg-ds-surface hover:text-ds-ink focus-visible:shadow-ds-focus";

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-[200]" onClick={onClose} />

      {/* Drawer */}
      <div className="border-ds-border bg-ds-canvas shadow-ds-3 fixed top-0 right-0 bottom-0 z-[201] flex w-[280px] flex-col border-l">
        {/* Header */}
        <div className="border-ds-border flex items-center gap-2 border-b px-3.5 py-3">
          <span className="text-ds-ink flex-1 text-[13px] font-semibold">Moje style / prompty</span>
          <button onClick={() => void loadStyles()} title="Odśwież" className={iconButtonClass}>
            <RefreshCw size={13} />
          </button>
          <button onClick={onClose} className={iconButtonClass}>
            <X size={15} />
          </button>
        </div>

        {/* Save current prompt */}
        <div className="border-ds-border border-b px-3 py-2.5">
          {showSaveForm ? (
            <div className="flex gap-1.5">
              <Input
                autoFocus
                value={saveName}
                onChange={(e) => {
                  setSaveName(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleSave();
                  if (e.key === "Escape") setShowSaveForm(false);
                }}
                placeholder="Nazwa stylu…"
                className="h-8 flex-1 px-2 py-1 text-xs"
              />
              <Button
                size="sm"
                onClick={() => void handleSave()}
                disabled={!saveName.trim() || saving}
                className="h-8 px-2.5 text-[11px] font-semibold"
              >
                {saving ? "…" : "Zapisz"}
              </Button>
            </div>
          ) : (
            <button
              onClick={() => {
                setShowSaveForm(true);
              }}
              disabled={!currentPrompt.trim()}
              className="border-ds-border-strong text-ds-muted hover:bg-ds-surface hover:text-ds-ink focus-visible:shadow-ds-focus flex w-full cursor-pointer items-center gap-1.5 rounded-[var(--dt-radius-sm)] border border-dashed px-2.5 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <BookmarkPlus size={13} /> Zapisz aktualny prompt jako styl
            </button>
          )}
        </div>

        {/* Style list */}
        <div className="flex-1 overflow-y-auto">
          {loading && <p className="text-ds-subtle m-0 px-4 py-6 text-center text-xs">Ładowanie…</p>}
          {!loading && styles.length === 0 && (
            <p className="text-ds-subtle m-0 px-4 py-6 text-center text-xs">
              Brak stylów dla tej kategorii. Wpisz prompt w edytorze i użyj przycisku powyżej.
            </p>
          )}
          {!loading &&
            styles.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  onApply(s.prompt);
                  onClose();
                }}
                className="border-ds-border/60 hover:bg-ds-surface focus-visible:shadow-ds-focus block w-full cursor-pointer border-b px-3 py-[9px] text-left transition-colors"
              >
                <div className="text-ds-ink mb-0.5 text-xs font-semibold">{s.name}</div>
                <div className="text-ds-subtle truncate text-[11px]">{s.description ?? s.prompt}</div>
              </button>
            ))}
        </div>

        {/* Footer */}
        <div className="border-ds-border border-t px-3 py-2.5">
          <a href="/styles" className="text-ds-primary text-[11px] no-underline hover:underline">
            Zarządzaj wszystkimi stylami →
          </a>
        </div>
      </div>
    </>
  );
}
