import { Button } from "@/components/ui/button";

interface TransformedImagePanelProps {
  resultUrl: string | null;
  originalUrl: string | null;
  isTransforming: boolean;
  error: string | null;
  previewMode: "after" | "before-after";
  onTogglePreview: () => void;
  currentJobId: string | null;
  resultSaved: boolean;
  onSaveResult: () => void;
  onClearResult: () => void;
}

export default function TransformedImagePanel({
  resultUrl,
  originalUrl,
  isTransforming,
  error,
  previewMode,
  onTogglePreview,
  currentJobId,
  resultSaved,
  onSaveResult,
  onClearResult,
}: TransformedImagePanelProps) {
  const hasResult = !isTransforming && error === null && resultUrl !== null;

  return (
    <div className="editor-panel bg-ds-canvas relative flex flex-col items-center justify-center p-4">
      {/* Transforming spinner */}
      {isTransforming && (
        <div className="bg-ds-canvas absolute inset-0 z-10 flex flex-col items-center justify-center gap-4">
          <div className="border-ds-border border-t-ds-primary size-10 animate-spin rounded-full border-[3px] [animation-duration:0.8s]" />
          <p className="text-ds-muted text-sm">Przetwarzanie…</p>
        </div>
      )}

      {/* Error */}
      {!isTransforming && error !== null && (
        <div className="border-ds-danger/30 bg-ds-danger-soft max-w-xs rounded-[var(--dt-radius-lg)] border p-6 text-center">
          <p className="text-ds-danger mb-3 text-sm">Transformacja nie powiodła się. Spróbuj ponownie.</p>
        </div>
      )}

      {/* Result: after mode */}
      {hasResult && previewMode === "after" && (
        <div className="flex size-full flex-col gap-2">
          <img src={resultUrl} alt="Wynik transformacji" className="min-h-0 w-full flex-1 object-contain" />
          <ResultActions
            currentJobId={currentJobId}
            resultSaved={resultSaved}
            onSaveResult={onSaveResult}
            onClearResult={onClearResult}
            onTogglePreview={onTogglePreview}
            compareLabel="Porównaj"
          />
        </div>
      )}

      {/* Result: before-after mode */}
      {hasResult && previewMode === "before-after" && (
        <div className="flex size-full flex-col gap-2">
          <div className="flex min-h-0 flex-1 gap-2">
            <div className="relative min-w-0 flex-1">
              <img src={originalUrl ?? ""} alt="Przed" className="size-full object-contain" />
              <span className={compareTagClass}>PRZED</span>
            </div>
            <div className="relative min-w-0 flex-1">
              <img src={resultUrl} alt="Po" className="size-full object-contain" />
              <span className={compareTagClass}>PO</span>
            </div>
          </div>
          <ResultActions
            currentJobId={currentJobId}
            resultSaved={resultSaved}
            onSaveResult={onSaveResult}
            onClearResult={onClearResult}
            onTogglePreview={onTogglePreview}
            compareLabel="Widok po"
          />
        </div>
      )}

      {/* Empty state */}
      {!isTransforming && error === null && resultUrl === null && (
        <p className="text-ds-subtle text-center text-sm">Wybierz styl i kliknij Zastosuj</p>
      )}
    </div>
  );
}

const compareTagClass =
  "absolute top-1.5 left-1.5 rounded-[4px] bg-ds-night/75 px-1.5 py-0.5 text-[10px] font-bold tracking-[0.05em] text-ds-on-night";

interface ResultActionsProps {
  currentJobId: string | null;
  resultSaved: boolean;
  onSaveResult: () => void;
  onClearResult: () => void;
  onTogglePreview: () => void;
  compareLabel: string;
}

function ResultActions({
  currentJobId,
  resultSaved,
  onSaveResult,
  onClearResult,
  onTogglePreview,
  compareLabel,
}: ResultActionsProps) {
  return (
    <div className="flex shrink-0 justify-end gap-1.5">
      <Button variant="secondary" size="sm" onClick={onTogglePreview} className="text-xs">
        {compareLabel}
      </Button>

      {currentJobId && !resultSaved && (
        <Button size="sm" onClick={onSaveResult} className="text-xs font-semibold">
          Zapisz wynik
        </Button>
      )}

      {resultSaved && <span className="text-ds-success px-3 py-[5px] text-xs font-semibold">Zapisano ✓</span>}

      <Button
        variant="secondary"
        size="sm"
        onClick={onClearResult}
        title="Wyczyść wynik transformacji"
        className="text-ds-muted text-xs"
      >
        Wyczyść
      </Button>
    </div>
  );
}
