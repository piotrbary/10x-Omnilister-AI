import { useId, useState } from "react";
import {
  COMMENT_MAX,
  OTHER_COMMENT_MIN,
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  ReportInput,
  type ReportReason,
} from "@/lib/style-moderation";
import { cpLength } from "@/lib/text";

export type ReportOutcome = "reported" | "gone";

interface Props {
  styleId: string;
  styleName: string;
  onClose: () => void;
  onDone: (outcome: ReportOutcome) => void;
}

/** US-02 (#15): pick a reason (+ comment, required for "other") and report a style. */
export function ReportStyleDialog({ styleId, styleName, onClose, onDone }: Props) {
  const titleId = useId();
  const commentId = useId();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit() {
    if (!reason) {
      setError("Wybierz powód zgłoszenia.");
      return;
    }
    const parsed = ReportInput.safeParse({ reason, comment });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Nieprawidłowe dane.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/styles/${styleId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, comment: parsed.data.comment }),
      });
      if (res.status === 201 || res.status === 200) {
        onDone("reported");
        return;
      }
      if (res.status === 404) {
        onDone("gone");
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(
        body.error === "cannot_report_own_style"
          ? "Nie możesz zgłosić własnego stylu."
          : body.error === "cannot_report_system_style"
            ? "Stylów systemowych nie można zgłaszać."
            : "Nie udało się wysłać zgłoszenia. Spróbuj ponownie.",
      );
    } catch {
      setError("Błąd sieci — spróbuj ponownie.");
    } finally {
      setSending(false);
    }
  }

  const commentLength = cpLength(comment.trim());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6 text-white shadow-xl"
      >
        <h2 id={titleId} className="mb-1 text-lg font-semibold">
          Zgłoś styl
        </h2>
        <p className="mb-4 text-sm text-white/60">{styleName}</p>

        <fieldset className="mb-4 flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Powód</legend>
          {REPORT_REASONS.map((value) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="report-reason"
                value={value}
                checked={reason === value}
                onChange={() => {
                  setReason(value);
                  setError(null);
                }}
              />
              {REPORT_REASON_LABELS[value]}
            </label>
          ))}
        </fieldset>

        <label htmlFor={commentId} className="mb-1 block text-sm font-medium">
          Komentarz {reason === "other" ? `(wymagany, min. ${OTHER_COMMENT_MIN} znaków)` : "(opcjonalnie)"}
        </label>
        <textarea
          id={commentId}
          value={comment}
          onChange={(e) => {
            setComment(e.target.value);
          }}
          rows={3}
          className="w-full rounded-lg border border-white/10 bg-white/5 p-2 text-sm"
        />
        <p className="mt-1 text-right text-xs text-white/40">
          {commentLength}/{COMMENT_MAX}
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
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {sending ? "Wysyłanie…" : "Wyślij zgłoszenie"}
          </button>
        </div>
      </div>
    </div>
  );
}
