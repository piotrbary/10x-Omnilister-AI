import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldHint, Label, Textarea } from "@/components/ui/field";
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
    <Dialog
      title={copy.title}
      description={item.name}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Anuluj
          </Button>
          <Button
            type="button"
            variant={action === "hide" ? "danger" : "success"}
            onClick={() => {
              void submit();
            }}
            disabled={sending}
          >
            {sending ? "Zapisywanie…" : copy.submit}
          </Button>
        </>
      }
    >
      <Label htmlFor={noteId}>{copy.noteLabel}</Label>
      <Textarea
        id={noteId}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
        }}
        rows={4}
      />
      <FieldHint className="text-right">
        {cpLength(note.trim())}/{NOTE_MAX}
      </FieldHint>

      {error && (
        <Alert role="alert" tone="danger" className="mt-2 px-3 py-2">
          {error}
        </Alert>
      )}
    </Dialog>
  );
}
