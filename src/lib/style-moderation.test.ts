import { describe, it, expect } from "vitest";
import { TRANSITIONS } from "../../tests/fixtures/moderation-transitions";
import {
  AUTO_HIDE_THRESHOLD,
  ReportInput,
  moderatorActions,
  transition,
  type ModerationEvent,
} from "./style-moderation";

function toEvent(event: (typeof TRANSITIONS)[number]["event"]): ModerationEvent {
  if (event === "report") return { type: "report", alreadyReportedByActor: false };
  if (event === "report-again") return { type: "report", alreadyReportedByActor: true };
  return { type: event };
}

describe("transition() — every cell of the epic table", () => {
  it.each(TRANSITIONS)("$status (n=$openReports) + $event", (c) => {
    const result = transition(c.status, toEvent(c.event), c.openReports);
    if (c.expect.ok) {
      expect(result).toMatchObject({ ok: true, to: c.expect.to });
      if (c.expect.autoHidden) expect(result).toMatchObject({ autoHidden: true });
    } else {
      expect(result).toEqual({ ok: false, error: c.expect.error });
    }
  });

  it("auto-hides exactly at the threshold", () => {
    expect(AUTO_HIDE_THRESHOLD).toBe(3);
    expect(transition("under_review", { type: "report", alreadyReportedByActor: false }, 1)).toMatchObject({
      to: "under_review",
    });
    expect(transition("under_review", { type: "report", alreadyReportedByActor: false }, 2)).toMatchObject({
      to: "hidden",
    });
  });
});

describe("moderatorActions()", () => {
  it("offers only the transitions the table allows", () => {
    expect(moderatorActions("active")).toEqual([]);
    expect(moderatorActions("under_review")).toEqual(["hide", "restore"]);
    expect(moderatorActions("hidden")).toEqual(["restore"]);
  });
});

describe("ReportInput — same rules as the style_reports CHECKs", () => {
  const ok = (input: unknown) => ReportInput.safeParse(input).success;

  it("accepts known reasons with an optional comment", () => {
    expect(ok({ reason: "spam" })).toBe(true);
    expect(ok({ reason: "hallucination", comment: "dodaje skórzane fotele" })).toBe(true);
    expect(ok({ reason: "spam", comment: null })).toBe(true);
  });

  it("rejects unknown reasons", () => {
    expect(ok({ reason: "boring" })).toBe(false);
    expect(ok({})).toBe(false);
  });

  it("'other' needs 10–500 code points after trimming", () => {
    expect(ok({ reason: "other" })).toBe(false);
    expect(ok({ reason: "other", comment: "\t\t\t" })).toBe(false);
    expect(ok({ reason: "other", comment: "123456789" })).toBe(false);
    expect(ok({ reason: "other", comment: "1234567890" })).toBe(true);
    expect(ok({ reason: "other", comment: "😀".repeat(9) })).toBe(false);
    expect(ok({ reason: "other", comment: "😀".repeat(10) })).toBe(true);
    expect(ok({ reason: "other", comment: "x".repeat(500) })).toBe(true);
    expect(ok({ reason: "other", comment: "x".repeat(501) })).toBe(false);
  });

  it("normalises the comment (edge whitespace trimmed, blank → null, inner newlines kept)", () => {
    expect(ReportInput.parse({ reason: "spam", comment: "  \t " }).comment).toBeNull();
    expect(ReportInput.parse({ reason: "spam", comment: " a\nb \n" }).comment).toBe("a\nb");
  });

  it("caps any comment at 500 code points", () => {
    expect(ok({ reason: "spam", comment: "😀".repeat(500) })).toBe(true);
    expect(ok({ reason: "spam", comment: "😀".repeat(501) })).toBe(false);
  });
});
