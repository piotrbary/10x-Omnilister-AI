import { z } from "zod";
import { cpLength, normText } from "@/lib/text";

// Style moderation domain rules (epic E-01, context/changes/style-moderation/epic.md).
// The database (report_style / moderate_style RPCs) is the authority; this module
// mirrors the transition table for the UI and unit tests, and
// tests/integration/moderation/parity.test.ts keeps the two in sync.

export const MODERATION_STATUSES = ["active", "under_review", "hidden"] as const;
export type ModerationStatus = (typeof MODERATION_STATUSES)[number];

export const REPORT_REASONS = ["hallucination", "spam", "offensive", "prompt_injection", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  hallucination: "Dodaje cechy, których produkt nie ma",
  spam: "Spam",
  offensive: "Treść obraźliwa",
  prompt_injection: "Próba manipulacji modelem (prompt injection)",
  other: "Inny powód",
};

/** Open reports that hide a style automatically (report_style: c_threshold). */
export const AUTO_HIDE_THRESHOLD = 3;

export const COMMENT_MAX = 500;
export const OTHER_COMMENT_MIN = 10;

export type ModerationEvent =
  { type: "report"; alreadyReportedByActor: boolean } | { type: "hide" } | { type: "restore" };

export type TransitionResult =
  | { ok: true; to: ModerationStatus; autoHidden?: boolean; newReport: boolean }
  | { ok: false; error: "not_found" | "invalid_transition" };

/**
 * Pure transition table from the epic.
 * @param openReports open reports BEFORE the event
 */
export function transition(status: ModerationStatus, event: ModerationEvent, openReports: number): TransitionResult {
  switch (event.type) {
    case "report": {
      // A hidden style is invisible to everyone but its author → behaves like a missing one.
      if (status === "hidden") return { ok: false, error: "not_found" };
      if (event.alreadyReportedByActor) return { ok: true, to: status, newReport: false };
      if (openReports + 1 >= AUTO_HIDE_THRESHOLD) return { ok: true, to: "hidden", autoHidden: true, newReport: true };
      return { ok: true, to: "under_review", newReport: true };
    }
    case "hide":
      return status === "under_review"
        ? { ok: true, to: "hidden", newReport: false }
        : { ok: false, error: "invalid_transition" };
    case "restore":
      return status === "active"
        ? { ok: false, error: "invalid_transition" }
        : { ok: true, to: "active", newReport: false };
  }
}

/** Which moderator buttons a queue item offers (US-04 UI). */
export function moderatorActions(status: ModerationStatus): ("hide" | "restore")[] {
  return (["hide", "restore"] as const).filter((type) => transition(status, { type }, 0).ok);
}

// --- Input validation (same rules as the style_reports CHECK constraints) ------

const optionalComment = z
  .string()
  .optional()
  .nullable()
  .transform((value) => normText(value));

export const ReportInput = z
  .object({
    reason: z.enum(REPORT_REASONS),
    comment: optionalComment,
  })
  .superRefine((input, ctx) => {
    const length = input.comment === null ? 0 : cpLength(input.comment);
    if (length > COMMENT_MAX) {
      ctx.addIssue({ code: "custom", path: ["comment"], message: `Maksymalnie ${COMMENT_MAX} znaków.` });
    }
    if (input.reason === "other" && length < OTHER_COMMENT_MIN) {
      ctx.addIssue({
        code: "custom",
        path: ["comment"],
        message: `Przy powodzie „Inny” opisz problem (min. ${OTHER_COMMENT_MIN} znaków).`,
      });
    }
  });
export type ReportInput = z.infer<typeof ReportInput>;

// --- Moderator decision (US-04 §4; same rules as moderate_style()) --------------

export const NOTE_HIDE_MIN = 5;
export const NOTE_MAX = 1000;

export const DecisionInput = z
  .object({
    action: z.enum(["hide", "restore"]),
    version: z.number().int().min(0),
    note: optionalComment,
  })
  .superRefine((input, ctx) => {
    const length = input.note === null ? 0 : cpLength(input.note);
    if (length > NOTE_MAX) {
      ctx.addIssue({ code: "custom", path: ["note"], message: `Maksymalnie ${NOTE_MAX} znaków.` });
    }
    if (input.action === "hide" && length < NOTE_HIDE_MIN) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: `Przy ukryciu podaj uzasadnienie (min. ${NOTE_HIDE_MIN} znaków).`,
      });
    }
  });
export type DecisionInput = z.infer<typeof DecisionInput>;
