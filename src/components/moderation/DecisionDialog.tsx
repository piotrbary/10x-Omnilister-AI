import { useId, useState } from "react";
import { DecisionInput, NOTE_HIDE_MIN, NOTE_MAX } from "@/lib/style-moderation";
import { cpLength } from "@/lib/text";
import type { QueueItem } from "@/lib/moderation-queue";

export type DecisionAction = "hide" | "restore";
/** done = applied; stale = the item changed or is gone, the list must be refreshed. */
export type DecisionOutcome = "done" | "stale";

interface Props {
  item: QueueItem;
  action: DecisionAction;
  onClose: () => void;
  onDone: (outcome: DecisionOutcome) => void;
}

const COPY: Record<DecisionAction, { title: string; submit: string; noteLabel: string }> = {
  hide: { title: "Ukryj styl", submit: "Ukryj", noteLabel: `Uzasadnienie (wymagane, min. ${NOTE_HIDE_MIN} znaków)` },
  restore: { title: "Przywróć styl", submit: "Przywróć", noteLabel: "Notatka (opcjonalnie)" },
};

/** US-04 (#17): confirm a moderator decision with a note; sends the item's version. */
export function DecisionDialog({ item, action, onClose, onDone }: Props) {
  const titleId = useId();
  const noteId = useId();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const copy = COPY[action];

  async function submit() {
    const parsed = DecisionInput.safeParse({ action, version: item.version, note });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Nieprawidłowe dane.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/moderation/styles/${item.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, version: item.version, note: parsed.data.note }),
      });
      if (res.ok) {
        onDone("done");
        return;
      }
      if (res.status === 409 || res.status === 404) {
        onDone("stale");
        return;
      }
      setError("Nie udało się zapisać decyzji. Spróbuj ponownie.");
    } catch {
      setError("Błąd sieci — spróbuj ponownie.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6 text-white shadow-xl"
      >
        <h2 id={titleId} className="mb-1 text-lg font-semibold">
          {copy.title}
        </h2>
        <p className="mb-4 text-sm text-white/60">{item.name}</p>

        <label htmlFor={noteId} className="mb-1 block text-sm font-medium">
          {copy.noteLabel}
        </label>
        <textarea
          id={noteId}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
          rows={4}
          className="w-full rounded-lg border border-white/10 bg-white/5 p-2 text-sm"
        />
        <p className="mt-1 text-right text-xs text-white/40">
          {cpLength(note.trim())}/{NOTE_MAX}
        </p>

        {error && (
          <p role="alert" className="mt-2 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
            {error}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-white/70">
            Anuluj
          </button>
          <button
            type="button"
            onClick={() => {
              void submit();
            }}
            disabled={sending}
            className={`rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 ${
              action === "hide" ? "bg-red-600" : "bg-emerald-600"
            }`}
          >
            {sending ? "Zapisywanie…" : copy.submit}
          </button>
        </div>
      </div>
    </div>
  );
}
