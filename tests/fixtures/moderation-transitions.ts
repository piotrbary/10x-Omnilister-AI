// The transition table from context/changes/style-moderation/epic.md, written out
// independently of src/lib/style-moderation.ts. Both the unit tests (TS) and the
// parity integration test (SQL RPCs) assert against THIS table — never against
// each other — so a drift in either implementation fails CI.

export type Status = "active" | "under_review" | "hidden";
export type Event = "report" | "report-again" | "hide" | "restore";

export interface TransitionCase {
  status: Status;
  /** open reports before the event */
  openReports: number;
  event: Event;
  expect: { ok: true; to: Status; autoHidden?: boolean } | { ok: false; error: "not_found" | "invalid_transition" };
  /** cells implemented by US-04 (moderate_style) — parity test marks them todo until then */
  needsUs04?: boolean;
}

export const TRANSITIONS: TransitionCase[] = [
  // report by a new reporter
  { status: "active", openReports: 0, event: "report", expect: { ok: true, to: "under_review" } },
  { status: "under_review", openReports: 1, event: "report", expect: { ok: true, to: "under_review" } },
  { status: "under_review", openReports: 2, event: "report", expect: { ok: true, to: "hidden", autoHidden: true } },
  { status: "hidden", openReports: 3, event: "report", expect: { ok: false, error: "not_found" } },
  // report again by someone who already has an open report
  { status: "under_review", openReports: 1, event: "report-again", expect: { ok: true, to: "under_review" } },
  { status: "under_review", openReports: 2, event: "report-again", expect: { ok: true, to: "under_review" } },
  { status: "hidden", openReports: 3, event: "report-again", expect: { ok: false, error: "not_found" } },
  // moderator decisions
  {
    status: "active",
    openReports: 0,
    event: "hide",
    expect: { ok: false, error: "invalid_transition" },
    needsUs04: true,
  },
  { status: "under_review", openReports: 1, event: "hide", expect: { ok: true, to: "hidden" }, needsUs04: true },
  {
    status: "hidden",
    openReports: 3,
    event: "hide",
    expect: { ok: false, error: "invalid_transition" },
    needsUs04: true,
  },
  {
    status: "active",
    openReports: 0,
    event: "restore",
    expect: { ok: false, error: "invalid_transition" },
    needsUs04: true,
  },
  { status: "under_review", openReports: 1, event: "restore", expect: { ok: true, to: "active" }, needsUs04: true },
  { status: "hidden", openReports: 3, event: "restore", expect: { ok: true, to: "active" }, needsUs04: true },
];
