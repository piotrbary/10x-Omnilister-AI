"use client";

import { useState, useCallback } from "react";
import type { ObjectCategory } from "@/lib/config";
import { scoringConfig } from "@/lib/config";
import type { QualityScoreSnapshot } from "@/types/transformations";
import type { PhotoScoreResult } from "@/types/analysis";

// ── types ──────────────────────────────────────────────────────────────────

interface Photo {
  id: string;
  thumbnail_url: string | null;
  original_url: string;
}

interface AnalysisSectionProps {
  objectId: string;
  photos: Photo[];
  initialCategory?: ObjectCategory | null;
  initialFeaturesText?: string | null;
  initialScores?: Record<string, QualityScoreSnapshot>;
}

type PhotoUIState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; snapshot: QualityScoreSnapshot; scoreId: string }
  | { status: "error"; message: string };

// ── constants ─────────────────────────────────────────────────────────────

const DIMENSIONS: { key: keyof Omit<QualityScoreSnapshot, "overall" | "is_sales_ready">; label: string }[] = [
  { key: "sharpness", label: "Sharpness" },
  { key: "lighting", label: "Lighting" },
  { key: "background", label: "Background" },
  { key: "object_features", label: "Object Features" },
  { key: "damage_defects", label: "Damage & Defects" },
  { key: "labels", label: "Labels" },
  { key: "angle_coverage", label: "Angle & Coverage" },
  { key: "sales_readiness", label: "Sales Readiness" },
];

const CATEGORY_LABELS: Record<ObjectCategory, string> = {
  car: "Car",
  "real-estate": "Real Estate",
  item: "Item",
};

// ── helpers ───────────────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score >= 7) return "bg-ds-success";
  if (score >= 4) return "bg-ds-warning";
  return "bg-ds-danger";
}

function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`block size-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
    />
  );
}

// ── ScoreGrid ─────────────────────────────────────────────────────────────

function ScoreGrid({ snapshot }: { snapshot: QualityScoreSnapshot }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[320px] text-sm">
        <tbody>
          {DIMENSIONS.map(({ key, label }) => {
            const val = snapshot[key];
            return (
              <tr key={key} className="border-ds-border border-t">
                <td className="text-ds-muted py-1.5 pr-3 whitespace-nowrap">{label}</td>
                <td className="w-full py-1.5">
                  <div className="flex items-center gap-2">
                    <div className="bg-ds-surface h-1.5 flex-1 rounded-full">
                      <div
                        className={`h-1.5 rounded-full ${scoreColor(val)}`}
                        style={{ width: `${(val / 10) * 100}%` }}
                      />
                    </div>
                    <span className="text-ds-text w-6 text-right tabular-nums">{val.toFixed(1)}</span>
                  </div>
                </td>
              </tr>
            );
          })}
          <tr className="border-ds-border-strong border-t-2">
            <td className="text-ds-ink py-2 pr-3 font-semibold whitespace-nowrap">Overall</td>
            <td className="py-2">
              <div className="flex items-center gap-2">
                <div className="bg-ds-surface h-2 flex-1 rounded-full">
                  <div
                    className={`h-2 rounded-full ${scoreColor(snapshot.overall)}`}
                    style={{ width: `${(snapshot.overall / 10) * 100}%` }}
                  />
                </div>
                <span className="text-ds-ink w-6 text-right font-semibold tabular-nums">
                  {snapshot.overall.toFixed(2)}
                </span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div className="mt-2">
        {snapshot.is_sales_ready ? (
          <span className="bg-ds-success-soft text-ds-success inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
            <span className="bg-ds-success size-1.5 rounded-full" />
            Ready to publish
          </span>
        ) : (
          <span className="bg-ds-warning-soft text-ds-warning inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
            <span className="bg-ds-warning size-1.5 rounded-full" />
            Needs improvement
          </span>
        )}
      </div>
    </div>
  );
}

// ── PhotoRow ──────────────────────────────────────────────────────────────

interface PhotoRowProps {
  photo: Photo;
  checked: boolean;
  state: PhotoUIState;
  onToggle: () => void;
  onRetry: () => void;
  onReanalyze: () => void;
}

function PhotoRow({ photo, checked, state, onToggle, onRetry, onReanalyze }: PhotoRowProps) {
  const imgSrc = photo.thumbnail_url ?? photo.original_url;

  return (
    <div className="bg-ds-canvas border-ds-border shadow-ds-1 flex flex-col gap-3 rounded-xl border p-3">
      <div className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          disabled={state.status === "loading"}
          className="accent-ds-primary size-4 rounded disabled:opacity-50"
        />
        <img src={imgSrc} alt="" className="bg-ds-surface size-12 shrink-0 rounded-lg object-cover" loading="lazy" />
        <span className="text-ds-subtle flex-1 truncate font-mono text-xs">{photo.id.slice(0, 8)}…</span>

        {state.status === "loading" && <Spinner className="text-ds-primary" />}

        {state.status === "success" && (
          <button
            onClick={onReanalyze}
            className="text-ds-muted hover:text-ds-ink focus-visible:shadow-ds-focus shrink-0 rounded-[var(--dt-radius-md)] text-xs transition-colors focus-visible:outline-none"
          >
            Re-analyze
          </button>
        )}
      </div>

      {state.status === "success" && <ScoreGrid snapshot={state.snapshot} />}

      {state.status === "error" && (
        <div className="bg-ds-danger-soft text-ds-danger border-ds-danger/25 flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
          <span>Analysis failed — {state.message}</span>
          <button
            onClick={onRetry}
            className="border-ds-danger/40 bg-ds-canvas hover:border-ds-danger focus-visible:shadow-ds-focus ml-3 shrink-0 rounded-md border px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

// ── AnalysisSection ────────────────────────────────────────────────────────

export default function AnalysisSection({
  objectId,
  photos,
  initialCategory = null,
  initialFeaturesText = null,
  initialScores = {},
}: AnalysisSectionProps) {
  // Seed photo states from initialScores
  const [photoStates, setPhotoStates] = useState<Record<string, PhotoUIState>>(() => {
    const init: Record<string, PhotoUIState> = {};
    for (const photo of photos) {
      const snap = initialScores[photo.id];
      init[photo.id] = snap ? { status: "success", snapshot: snap, scoreId: "" } : { status: "idle" };
    }
    return init;
  });

  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [category, setCategory] = useState<ObjectCategory | null>(initialCategory);
  const [prevCategory, setPrevCategory] = useState<ObjectCategory | null>(initialCategory);
  const [featuresText, setFeaturesText] = useState(initialFeaturesText ?? "");
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [isSavingFeatures, setIsSavingFeatures] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [featuresError, setFeaturesError] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [debugLogs, setDebugLogs] = useState<string[]>([]);

  // ── checkbox toggle ──────────────────────────────────────────────────

  function togglePhoto(photoId: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
  }

  function markReanalyze(photoId: string) {
    setCheckedIds((prev) => new Set([...prev, photoId]));
    setPhotoStates((prev) => ({ ...prev, [photoId]: { status: "idle" } }));
  }

  // ── analyze ──────────────────────────────────────────────────────────

  const runAnalysis = useCallback(
    async (idsToAnalyze: string[]) => {
      if (idsToAnalyze.length === 0) return;
      setGlobalError(null);

      // Set all targets to loading
      setPhotoStates((prev) => {
        const next = { ...prev };
        for (const id of idsToAnalyze) next[id] = { status: "loading" };
        return next;
      });

      try {
        const res = await fetch(`/api/objects/${objectId}/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ photo_ids: idsToAnalyze }),
        });

        if (res.status === 401) {
          window.location.assign("/auth/signin");
          return;
        }

        const data = (await res.json()) as {
          category?: ObjectCategory;
          features_text?: string;
          scores?: PhotoScoreResult[];
          error?: string;
          debug?: string[];
        };

        if (data.debug) setDebugLogs(data.debug);

        if (!res.ok) {
          // Use per-photo errors if available, otherwise fall back to global error
          const perPhotoErrors = data.scores ?? [];
          if (perPhotoErrors.length > 0) {
            setPhotoStates((prev) => {
              const next = { ...prev };
              for (const result of perPhotoErrors) {
                const msg = "error" in result ? result.error : (data.error ?? "Analysis failed");
                next[result.photo_id] = { status: "error", message: msg };
              }
              return next;
            });
          } else {
            setPhotoStates((prev) => {
              const next = { ...prev };
              for (const id of idsToAnalyze) {
                next[id] = { status: "error", message: data.error ?? "Unknown error" };
              }
              return next;
            });
          }
          return;
        }

        // Update category / features from response
        if (data.category) setCategory(data.category);
        if (data.features_text) setFeaturesText(data.features_text);

        // Apply per-photo results
        const scores = data.scores ?? [];
        setPhotoStates((prev) => {
          const next = { ...prev };
          for (const result of scores) {
            if ("error" in result) {
              next[result.photo_id] = { status: "error", message: result.error };
            } else {
              next[result.photo_id] = {
                status: "success",
                snapshot: result.snapshot,
                scoreId: result.score_id,
              };
            }
          }
          return next;
        });

        // Uncheck successfully processed photos
        setCheckedIds((prev) => {
          const next = new Set(prev);
          for (const result of scores) {
            if (!("error" in result)) next.delete(result.photo_id);
          }
          return next;
        });
      } catch {
        setPhotoStates((prev) => {
          const next = { ...prev };
          for (const id of idsToAnalyze) {
            next[id] = { status: "error", message: "Network error" };
          }
          return next;
        });
      }
    },
    [objectId],
  );

  // Only analyze checked photos that are idle or errored (not already succeeded)
  function handleAnalyze() {
    const toAnalyze = [...checkedIds].filter((id) => {
      const s = photoStates[id];
      return s?.status === "idle" || s?.status === "error";
    });
    void runAnalysis(toAnalyze);
  }

  function handleRetry(photoId: string) {
    void runAnalysis([photoId]);
  }

  // ── category PATCH ────────────────────────────────────────────────────

  async function handleCategoryChange(newCategory: ObjectCategory) {
    const optimistic = newCategory;
    setPrevCategory(category);
    setCategory(optimistic);
    setIsSavingCategory(true);
    setCategoryError(null);

    try {
      const res = await fetch(`/api/objects/${objectId}/category`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: newCategory }),
      });

      if (res.status === 401) {
        window.location.assign("/auth/signin");
        return;
      }

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setCategoryError(data.error ?? "Failed to save category");
        setCategory(prevCategory); // revert
      }
    } catch {
      setCategoryError("Network error — please try again");
      setCategory(prevCategory);
    } finally {
      setIsSavingCategory(false);
    }
  }

  // ── features PATCH ────────────────────────────────────────────────────

  async function handleSaveFeatures() {
    setIsSavingFeatures(true);
    setFeaturesError(null);

    try {
      const res = await fetch(`/api/objects/${objectId}/category`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: category ?? "item",
          features_text: featuresText,
        }),
      });

      if (res.status === 401) {
        window.location.assign("/auth/signin");
        return;
      }

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setFeaturesError(data.error ?? "Failed to save features");
      }
    } catch {
      setFeaturesError("Network error — please try again");
    } finally {
      setIsSavingFeatures(false);
    }
  }

  // ── derived ───────────────────────────────────────────────────────────

  const analyzableChecked = [...checkedIds].filter((id) => {
    const s = photoStates[id];
    return s?.status === "idle" || s?.status === "error";
  });
  const anyLoading = Object.values(photoStates).some((s) => s.status === "loading");
  const canAnalyze = analyzableChecked.length > 0 && !anyLoading;

  const hasAnyScore = Object.values(photoStates).some((s) => s.status === "success");

  // ── render ────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-6">
      {/* header + analyze button */}
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-ds-ink text-lg font-semibold">Photo Analysis</h2>
        <button
          onClick={handleAnalyze}
          disabled={!canAnalyze}
          className="bg-ds-primary text-ds-on-primary shadow-ds-1 hover:bg-ds-primary-hover focus-visible:shadow-ds-focus rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
        >
          {anyLoading ? (
            <span className="flex items-center gap-2">
              <Spinner />
              Analyzing…
            </span>
          ) : (
            `Analyze selected (${analyzableChecked.length})`
          )}
        </button>
      </div>

      {globalError && (
        <p className="bg-ds-danger-soft text-ds-danger border-ds-danger/25 rounded-lg border px-3 py-2 text-sm">
          {globalError}
        </p>
      )}

      {/* photo list */}
      <div className="flex flex-col gap-3">
        {photos.map((photo) => (
          <PhotoRow
            key={photo.id}
            photo={photo}
            checked={checkedIds.has(photo.id)}
            state={photoStates[photo.id] ?? { status: "idle" }}
            onToggle={() => {
              togglePhoto(photo.id);
            }}
            onRetry={() => {
              handleRetry(photo.id);
            }}
            onReanalyze={() => {
              markReanalyze(photo.id);
            }}
          />
        ))}
      </div>

      {/* category + features — show after first successful score */}
      {hasAnyScore && (
        <div className="bg-ds-canvas border-ds-border shadow-ds-1 flex flex-col gap-4 rounded-xl border p-4">
          {/* category */}
          <div className="flex flex-col gap-2">
            <label className="text-ds-ink text-sm font-medium">AI-detected category</label>
            <div className="flex items-center gap-3">
              <select
                value={category ?? ""}
                onChange={(e) => void handleCategoryChange(e.target.value as ObjectCategory)}
                disabled={isSavingCategory}
                className="border-ds-border-strong bg-ds-canvas text-ds-ink focus-visible:border-ds-primary focus-visible:shadow-ds-focus rounded-lg border px-3 py-1.5 text-sm focus-visible:outline-none disabled:opacity-50"
              >
                <option value="" disabled>
                  Select category
                </option>
                {scoringConfig.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              {isSavingCategory && <Spinner className="text-ds-primary" />}
            </div>
            {categoryError && <p className="text-ds-danger text-xs">{categoryError}</p>}
          </div>

          {/* features */}
          <div className="flex flex-col gap-2">
            <label className="text-ds-ink text-sm font-medium">Detected features</label>
            <textarea
              value={featuresText}
              onChange={(e) => {
                setFeaturesText(e.target.value);
              }}
              rows={3}
              className="border-ds-border-strong bg-ds-canvas text-ds-ink placeholder:text-ds-subtle focus-visible:border-ds-primary focus-visible:shadow-ds-focus resize-none rounded-lg border px-3 py-2 text-sm focus-visible:outline-none"
              placeholder="AI-generated description of the object's features…"
            />
            <div className="flex items-center gap-3">
              <button
                onClick={() => void handleSaveFeatures()}
                disabled={isSavingFeatures}
                className="border-ds-border-strong bg-ds-canvas text-ds-ink hover:bg-ds-surface focus-visible:shadow-ds-focus rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none disabled:opacity-50"
              >
                {isSavingFeatures ? (
                  <span className="flex items-center gap-2">
                    <Spinner />
                    Saving…
                  </span>
                ) : (
                  "Save"
                )}
              </button>
              {featuresError && <p className="text-ds-danger text-xs">{featuresError}</p>}
            </div>
          </div>
        </div>
      )}

      {/* Debug log panel */}
      {debugLogs.length > 0 && (
        <details className="bg-ds-surface border-ds-border rounded-xl border">
          <summary className="text-ds-muted hover:text-ds-ink cursor-pointer px-4 py-2 text-xs select-none">
            Debug logs ({debugLogs.length} lines)
          </summary>
          <textarea
            readOnly
            className="bg-ds-canvas text-ds-text border-ds-border block w-full resize-y rounded-b-xl border-t p-3 font-mono text-xs focus:outline-none"
            rows={12}
            value={debugLogs.join("\n")}
          />
        </details>
      )}
    </div>
  );
}
