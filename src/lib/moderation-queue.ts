import { z } from "zod";
import type { ReportReason } from "@/lib/style-moderation";

// US-03 (#16) — moderation queue contract.
// Spec: context/changes/style-moderation/specs/US-03-moderation-queue.md §2

/** Items per page (moderation_queue: c_limit). */
export const QUEUE_PAGE_SIZE = 100;

export const QUEUE_STATUSES = ["under_review", "hidden"] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export interface QueueReport {
  reason: ReportReason;
  comment: string | null;
  created_at: string;
}

export interface QueueItem {
  id: string;
  name: string;
  category: "car" | "real-estate" | "item";
  prompt: string;
  description: string | null;
  author_short_id: string;
  moderation_status: QueueStatus;
  /** moderation_version, passed back with a decision (US-04 §2). */
  version: number;
  open_reports: number;
  oldest_report_at: string | null;
  reports: QueueReport[];
}

export interface QueueResponse {
  items: QueueItem[];
  next_offset: number | null;
}

export const QueueQuery = z.object({
  status: z.enum(QUEUE_STATUSES, { message: "invalid_status" }).default("under_review"),
  offset: z.coerce.number({ message: "invalid_offset" }).int("invalid_offset").min(0, "invalid_offset").default(0),
});

/** Parses ?status=&offset=; empty values count as missing. Returns the error code on failure. */
export function parseQueueQuery(
  params: URLSearchParams,
): { ok: true; status: QueueStatus; offset: number } | { ok: false; error: "invalid_status" | "invalid_offset" } {
  const blank = (value: string | null) => (value === null || value === "" ? undefined : value);
  const raw = { status: blank(params.get("status")), offset: blank(params.get("offset")) };
  const parsed = QueueQuery.safeParse(raw);
  if (parsed.success) return { ok: true, ...parsed.data };
  const field = parsed.error.issues[0]?.path[0];
  return { ok: false, error: field === "status" ? "invalid_status" : "invalid_offset" };
}

/** Offset of the next page, or null when the RPC did not truncate. */
export function nextOffset(offset: number, truncated: boolean): number | null {
  return truncated ? offset + QUEUE_PAGE_SIZE : null;
}
