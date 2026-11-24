import type { QualityScoreSnapshot } from "@/types/transformations";

const DIMENSIONS: { key: keyof Omit<QualityScoreSnapshot, "overall" | "is_sales_ready">; label: string }[] = [
  { key: "sharpness", label: "Ostrość" },
  { key: "lighting", label: "Oświetlenie" },
  { key: "background", label: "Tło" },
  { key: "object_features", label: "Cechy obiektu" },
  { key: "damage_defects", label: "Wady i uszkodzenia" },
  { key: "labels", label: "Oznaczenia" },
  { key: "angle_coverage", label: "Kąt i pokrycie" },
  { key: "sales_readiness", label: "Gotowość sprzedażowa" },
];

function scoreBarColor(score: number): { fill: string; text: string } {
  if (score >= 7) return { fill: "bg-ds-success", text: "text-ds-success" };
  if (score >= 4) return { fill: "bg-ds-warning", text: "text-ds-warning" };
  return { fill: "bg-ds-danger", text: "text-ds-danger" };
}

interface ScoreBreakdownProps {
  snapshot: QualityScoreSnapshot;
}

export default function ScoreBreakdown({ snapshot }: ScoreBreakdownProps) {
  return (
    <div className="flex max-w-[360px] flex-col">
      {DIMENSIONS.map(({ key, label }) => {
        const val = snapshot[key];
        const { fill, text } = scoreBarColor(val);
        return (
          <div key={key} className="border-ds-border flex items-center gap-1.5 border-t py-[3px]">
            <span className="text-ds-muted w-[110px] shrink-0 text-[11px] whitespace-nowrap">{label}</span>
            <div className="bg-ds-border h-1 w-[140px] shrink-0 overflow-hidden rounded-[2px]">
              <div className={`h-full rounded-[2px] ${fill}`} style={{ width: `${(val / 10) * 100}%` }} />
            </div>
            <span className={`w-7 text-right text-[11px] font-medium tabular-nums ${text}`}>{val.toFixed(1)}</span>
          </div>
        );
      })}
    </div>
  );
}
