import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldHint, Label, Textarea } from "@/components/ui/field";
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
    <Dialog
      title="Zgłoś styl"
      description={styleName}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Anuluj
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              void submit();
            }}
            disabled={sending}
          >
            {sending ? "Wysyłanie…" : "Wyślij zgłoszenie"}
          </Button>
        </>
      }
    >
      <fieldset className="mb-4 flex flex-col gap-2">
        <legend className="text-ds-ink mb-2 text-sm font-medium">Powód</legend>
        {REPORT_REASONS.map((value) => (
          <label key={value} className="text-ds-text flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="report-reason"
              value={value}
              checked={reason === value}
              onChange={() => {
                setReason(value);
                setError(null);
              }}
              className="accent-ds-primary focus-visible:shadow-ds-focus size-4 focus-visible:outline-none"
            />
            {REPORT_REASON_LABELS[value]}
          </label>
        ))}
      </fieldset>

      <Label htmlFor={commentId}>
        Komentarz {reason === "other" ? `(wymagany, min. ${OTHER_COMMENT_MIN} znaków)` : "(opcjonalnie)"}
      </Label>
      <Textarea
        id={commentId}
        value={comment}
        onChange={(e) => {
          setComment(e.target.value);
        }}
        rows={3}
      />
      <FieldHint className="text-right">
        {commentLength}/{COMMENT_MAX}
      </FieldHint>

      {error && (
        <Alert role="alert" tone="danger" className="mt-2 px-3 py-2">
          {error}
        </Alert>
      )}
    </Dialog>
  );
}
