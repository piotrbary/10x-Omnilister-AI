import { useState, useEffect } from "react";
import { transformErrorMessage } from "@/lib/transform-errors";
import { aiConfig } from "@/lib/config";
import type { TransformationJob, QualityScoreSnapshot, FeedbackValue } from "@/types/transformations";

interface TransformationJobCardProps {
  job: TransformationJob;
  originalPhoto: { url: string };
  scoreBefore: QualityScoreSnapshot | null;
  saveChecked: boolean;
  onFeedback: (jobId: string, feedback: FeedbackValue) => void;
  onSaveToggle: (jobId: string, save: boolean) => void;
  onRetry: (jobId: string) => void;
}

const SCORE_DIMENSIONS: { key: keyof QualityScoreSnapshot; label: string }[] = [
  { key: "sharpness", label: "Sharpness" },
  { key: "lighting", label: "Lighting" },
  { key: "background", label: "Background" },
  { key: "object_features", label: "Object features" },
  { key: "damage_defects", label: "Damage/defects" },
  { key: "labels", label: "Labels" },
  { key: "angle_coverage", label: "Angle coverage" },
  { key: "sales_readiness", label: "Sales readiness" },
];

function fmt(n: number | undefined) {
  return typeof n === "number" ? n.toFixed(1) : "—";
}

export function TransformationJobCard({
  job,
  originalPhoto,
  scoreBefore,
  saveChecked,
  onFeedback,
  onSaveToggle,
  onRetry,
}: TransformationJobCardProps) {
  const isTerminal = job.status === "full_ready" || job.status === "saved";
  const isFailed = job.status === "failed";
  const isPending = !isTerminal && !isFailed;

  const [resultImgUrl, setResultImgUrl] = useState(job.result_url ?? "");
  useEffect(() => {
    if (!isTerminal || !job.id) return;
    fetch(`/api/transformations/${job.id}/result-url`)
      .then((r) => (r.ok ? (r.json() as Promise<{ url: string }>) : null))
      .then((data) => {
        if (data?.url) setResultImgUrl(data.url);
      })
      .catch(() => undefined);
  }, [job.id, isTerminal]);

  return (
    <div className="bg-ds-canvas border-ds-border shadow-ds-1 rounded-[var(--dt-radius-lg)] border p-4">
      {/* Pending */}
      {isPending && (
        <div className="flex flex-col items-center gap-3 py-8">
          <span className="border-ds-border border-t-ds-primary size-8 animate-spin rounded-full border-2" />
          <p className="text-ds-muted text-sm">Processing…</p>
        </div>
      )}

      {/* Failed */}
      {isFailed && (
        <div className="flex flex-col gap-3">
          <div className="border-ds-danger/25 bg-ds-danger-soft rounded-xl border px-4 py-3">
            <p className="text-ds-danger text-sm font-medium">Transformation failed</p>
            {job.error_message && (
              <p className="text-ds-danger mt-1 text-xs">
                {transformErrorMessage(job.error_message, "Transformacja zakończyła się błędem.")}
              </p>
            )}
          </div>
          <button
            onClick={() => {
              onRetry(job.id);
            }}
            disabled={job.retry_count >= aiConfig.maxRetries}
            className="border-ds-border-strong bg-ds-canvas text-ds-ink hover:bg-ds-surface focus-visible:shadow-ds-focus rounded-xl border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {job.retry_count >= aiConfig.maxRetries ? "Max retries reached" : "Retry"}
          </button>
        </div>
      )}

      {/* Full result */}
      {isTerminal && (
        <div className="flex flex-col gap-4">
          {/* Before / after images */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-ds-muted text-xs">Before</span>
              <img
                src={originalPhoto.url}
                alt="Before"
                className="bg-ds-surface border-ds-border aspect-square w-full rounded-lg border object-cover"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-ds-muted text-xs">After</span>
              <img
                src={resultImgUrl}
                alt="After"
                className="bg-ds-surface border-ds-border aspect-square w-full rounded-lg border object-cover"
              />
            </div>
          </div>

          {/* Score delta */}
          {scoreBefore && job.score_after && (
            <div className="bg-ds-surface border-ds-border flex items-center justify-between rounded-xl border px-4 py-3">
              <span className="text-ds-muted text-sm">Overall score</span>
              <span className="text-ds-ink font-mono text-sm font-medium">
                {fmt(scoreBefore.overall)} → {fmt(job.score_after.overall)}
              </span>
            </div>
          )}

          {/* Score details */}
          {scoreBefore && job.score_after && (
            <details className="bg-ds-surface border-ds-border rounded-xl border">
              <summary className="text-ds-text hover:text-ds-ink focus-visible:shadow-ds-focus cursor-pointer rounded-xl px-4 py-3 text-sm focus-visible:outline-none">
                Score details
              </summary>
              <div className="border-ds-border border-t px-4 pt-2 pb-3">
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {SCORE_DIMENSIONS.map(({ key, label }) => (
                    <div key={key} className="flex items-center justify-between py-0.5">
                      <span className="text-ds-muted text-xs">{label}</span>
                      <span className="text-ds-ink font-mono text-xs">
                        {fmt(scoreBefore[key] as number)} → {fmt(job.score_after?.[key] as number | undefined)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </details>
          )}

          {/* Feedback */}
          <div className="flex items-center gap-2">
            <span className="text-ds-muted text-xs">Rating:</span>
            <button
              onClick={() => {
                onFeedback(job.id, "improved");
              }}
              className={`focus-visible:shadow-ds-focus rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none ${
                job.feedback === "improved"
                  ? "bg-ds-success text-ds-on-primary border-ds-success"
                  : "border-ds-border-strong bg-ds-canvas text-ds-text hover:bg-ds-surface"
              }`}
            >
              👍 Improved
            </button>
            <button
              onClick={() => {
                onFeedback(job.id, "not_improved");
              }}
              className={`focus-visible:shadow-ds-focus rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none ${
                job.feedback === "not_improved"
                  ? "bg-ds-danger text-ds-on-primary border-ds-danger"
                  : "border-ds-border-strong bg-ds-canvas text-ds-text hover:bg-ds-surface"
              }`}
            >
              👎 No change
            </button>
          </div>

          {/* Save toggle */}
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={saveChecked}
              onChange={(e) => {
                onSaveToggle(job.id, e.target.checked);
              }}
              className="accent-ds-primary h-4 w-4 rounded"
            />
            <span className="text-ds-text text-sm">Save this photo</span>
          </label>
        </div>
      )}
    </div>
  );
}
