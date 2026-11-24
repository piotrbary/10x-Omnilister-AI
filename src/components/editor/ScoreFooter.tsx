import type { QualityScoreSnapshot } from "@/types/transformations";
import { Badge } from "@/components/ui/badge";
import ScoreBreakdown from "./ScoreBreakdown";

interface ScoreFooterProps {
  scoreBefore: QualityScoreSnapshot | null;
  scoreAfter: QualityScoreSnapshot | null;
}

function ScoreColumn({ label, snapshot }: { label: string; snapshot: QualityScoreSnapshot | null }) {
  return (
    <div className="flex-1 px-5 py-4">
      <div className="mb-3 flex items-baseline gap-2">
        <span className="text-ds-subtle text-[13px] font-semibold tracking-[0.05em] uppercase">{label}</span>
        {snapshot !== null ? (
          <>
            <span className="text-ds-ink text-[28px] leading-none font-bold">{snapshot.overall.toFixed(1)}</span>
            <Badge tone={snapshot.is_sales_ready ? "success" : "warning"} className="text-[11px] font-semibold">
              {snapshot.is_sales_ready ? "Gotowe do sprzedaży" : "Wymaga poprawy"}
            </Badge>
          </>
        ) : (
          <span className="text-ds-disabled text-[28px] leading-none font-bold">—</span>
        )}
      </div>
      {snapshot !== null ? (
        <ScoreBreakdown snapshot={snapshot} />
      ) : (
        <p className="text-ds-subtle m-0 text-[13px]">Brak danych</p>
      )}
    </div>
  );
}

export default function ScoreFooter({ scoreBefore, scoreAfter }: ScoreFooterProps) {
  return (
    <div className="border-ds-border bg-ds-canvas sticky bottom-0 flex max-h-60 overflow-y-auto border-t">
      <ScoreColumn label="Ocena przed" snapshot={scoreBefore} />
      <div className="bg-ds-border w-px shrink-0" />
      <ScoreColumn label="Ocena po" snapshot={scoreAfter} />
    </div>
  );
}
