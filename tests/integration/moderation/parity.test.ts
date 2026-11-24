import { describe, it, expect, afterEach } from "vitest";
import { TRANSITIONS, type TransitionCase } from "../../fixtures/moderation-transitions";
import type { TestUser } from "../setup";
import { cleanupStyles, createStyle, decideViaApi, reportViaApi, styleState } from "./helpers";

// Parity: the SQL RPCs implement exactly the epic's transition table
// (tests/fixtures/moderation-transitions.ts — the same table the TS unit tests use).
// Decision cells (hide/restore) run against moderate_style() (US-04).

afterEach(cleanupStyles);

const REPORTERS: TestUser[] = ["B", "C", "D"];

/** Brings a fresh style of A into `status` with `openReports` open reports, via the real RPC. */
async function arrange(c: TransitionCase) {
  const style = await createStyle("A");
  if (c.openReports > REPORTERS.length) throw new Error("not enough seeded reporters");
  for (const reporter of REPORTERS.slice(0, c.openReports)) {
    await reportViaApi(reporter, style.id, { reason: "spam" });
  }
  expect(await styleState(style.id)).toMatchObject({ status: c.status });
  return style;
}

const label = (c: TransitionCase) => `${c.status} (n=${String(c.openReports)}) + ${c.event}`;

describe("report_style() ⇔ epic transition table", () => {
  for (const c of TRANSITIONS.filter((t) => !t.needsUs04)) {
    it(label(c), async () => {
      const style = await arrange(c);
      // "report" = the next unused reporter; "report-again" = B, who reported first.
      const actor: TestUser = c.event === "report-again" ? "B" : (REPORTERS[c.openReports] ?? "M");
      const before = await styleState(style.id);
      const res = await reportViaApi(actor, style.id, { reason: "spam" });
      const after = await styleState(style.id);

      if (c.expect.ok) {
        expect(res.status).toBe(c.event === "report" ? 201 : 200);
        expect(after.status).toBe(c.expect.to);
        expect(after.openReports).toHaveLength(c.event === "report" ? c.openReports + 1 : c.openReports);
        const autoHides = after.actions.filter((a) => a.action === "auto_hide").length;
        expect(autoHides).toBe(c.expect.autoHidden ? 1 : 0);
      } else {
        expect(res.status).toBe(c.expect.error === "not_found" ? 404 : 409);
        expect(after).toEqual(before);
      }
    });
  }
});

describe("moderate_style() ⇔ epic transition table", () => {
  for (const c of TRANSITIONS.filter((t) => t.needsUs04)) {
    it(label(c), async () => {
      const style = await arrange(c);
      const before = await styleState(style.id);
      const res = await decideViaApi("M", style.id, {
        action: c.event,
        version: before.version,
        note: "decyzja moderatora",
      });
      const after = await styleState(style.id);

      if (c.expect.ok) {
        expect(res).toEqual({ status: 200, body: { from: c.status, to: c.expect.to } });
        expect(after.status).toBe(c.expect.to);
        expect(after.openReports).toHaveLength(c.event === "restore" ? 0 : c.openReports);
        expect(after.actions.at(-1)).toMatchObject({ action: c.event, from_status: c.status, to_status: c.expect.to });
      } else {
        expect(res).toEqual({ status: 409, body: { error: c.expect.error } });
        expect(after).toEqual(before);
      }
    });
  }
});
