import type { QualityScoreSnapshot } from "@/types/transformations";
import { Badge } from "@/components/ui/badge";

const DIMENSIONS: { key: keyof Omit<QualityScoreSnapshot, "overall" | "is_sales_ready">; label: string }[] = [
  { key: "sharpness", label: "Ostrość" },
  { key: "lighting", label: "Oświetlenie" },
  { key: "background", label: "Tło" },
  { key: "object_features", label: "Cechy" },
  { key: "damage_defects", label: "Wady" },
  { key: "labels", label: "Oznaczenia" },
  { key: "angle_coverage", label: "Kąt" },
  { key: "sales_readiness", label: "Sprzedaż" },
];

function scoreColor(val: number): string {
  if (val >= 7) return "text-ds-success";
  if (val >= 4) return "text-ds-warning";
  return "text-ds-danger";
}

function ScoreSection({ title, snapshot }: { title: string; snapshot: QualityScoreSnapshot | null }) {
  return (
    <div className="px-3 py-3.5">
      <p className="text-ds-subtle mt-0 mb-2 text-[10px] font-bold tracking-[0.07em] uppercase">{title}</p>

      {snapshot !== null ? (
        <>
          <div className="mb-2.5 flex items-baseline gap-1.5">
            <span className="text-ds-ink text-[22px] leading-none font-bold">{snapshot.overall.toFixed(1)}</span>
            <Badge
              tone={snapshot.is_sales_ready ? "success" : "warning"}
              className="px-1.5 py-0.5 text-[10px] font-semibold"
            >
              {snapshot.is_sales_ready ? "Gotowe" : "Popraw"}
            </Badge>
          </div>

          <div>
            {DIMENSIONS.map(({ key, label }) => {
              const val = snapshot[key];
              return (
                <div key={key} className="border-ds-border flex items-center justify-between border-t py-[3px]">
                  <span className="text-ds-muted text-[11px]">{label}</span>
                  <span className={`text-[11px] font-semibold tabular-nums ${scoreColor(val)}`}>{val.toFixed(1)}</span>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <p className="text-ds-subtle m-0 text-[11px]">Brak danych</p>
      )}
    </div>
  );
}

interface ScoreSidebarProps {
  scoreBefore: QualityScoreSnapshot | null;
  scoreAfter: QualityScoreSnapshot | null;
}

export default function ScoreSidebar({ scoreBefore, scoreAfter }: ScoreSidebarProps) {
  return (
    <div className="editor-panel border-ds-border bg-ds-canvas border-r">
      <ScoreSection title="Ocena przed" snapshot={scoreBefore} />
      <div className="bg-ds-border h-px" />
      <ScoreSection title="Ocena po" snapshot={scoreAfter} />
    </div>
  );
}
