import { describe, it, expect, afterEach } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "astro:env/server";
import { signInAs, TEST_USERS, withSql } from "../setup";
import { cleanupStyles, createStyle, listStylesViaApi, reportViaApi, styleState, SYSTEM_STYLE_ID } from "./helpers";

// US-02 (#15) — reporting a style. Real local Supabase, real sessions.
// Spec: context/changes/style-moderation/specs/US-02-report-style.md §6

afterEach(cleanupStyles);

const spam = { reason: "spam" };

describe("US-02 — happy path and idempotency", () => {
  it("AC1: B reports A's public style → 201, one open report in the DB, status under_review", async () => {
    const style = await createStyle("A");
    const res = await reportViaApi("B", style.id, { reason: "hallucination", comment: "dodaje skórzane fotele" });
    expect(res).toEqual({ status: 201, body: { ok: true } });

    const state = await styleState(style.id);
    expect(state.status).toBe("under_review");
    expect(state.openReports).toEqual([
      { reporter_user_id: TEST_USERS.B.id, reason: "hallucination", comment: "dodaje skórzane fotele" },
    ]);
  });

  it("AC2: reporting again → 200 and still exactly one report", async () => {
    const style = await createStyle("A");
    expect((await reportViaApi("B", style.id, spam)).status).toBe(201);
    expect((await reportViaApi("B", style.id, spam)).status).toBe(200);
    expect((await styleState(style.id)).openReports).toHaveLength(1);
  });

  it("AC2: two parallel reports by the same user still create exactly one row", async () => {
    const style = await createStyle("A");
    const results = await Promise.all([reportViaApi("B", style.id, spam), reportViaApi("B", style.id, spam)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect((await styleState(style.id)).openReports).toHaveLength(1);
  });

  it("AC10: the response does not reveal report counts", async () => {
    const style = await createStyle("A");
    const res = await reportViaApi("B", style.id, spam);
    expect(Object.keys(res.body)).toEqual(["ok"]);
  });
});

describe("US-02 — what cannot be reported", () => {
  it("AC3: own style → 400 cannot_report_own_style, nothing stored", async () => {
    const style = await createStyle("A");
    expect(await reportViaApi("A", style.id, spam)).toEqual({
      status: 400,
      body: { error: "cannot_report_own_style" },
    });
    expect((await styleState(style.id)).openReports).toEqual([]);
  });

  it("AC4: system preset → 400 cannot_report_system_style", async () => {
    const id = await SYSTEM_STYLE_ID();
    expect(await reportViaApi("B", id, spam)).toEqual({ status: 400, body: { error: "cannot_report_system_style" } });
  });

  it("AC8: someone else's private style → 404 (existence hidden) — permission test", async () => {
    const style = await createStyle("A", { isPublic: false });
    expect(await reportViaApi("B", style.id, spam)).toEqual({ status: 404, body: { error: "style_not_found" } });
    expect((await styleState(style.id)).openReports).toEqual([]);
  });

  it("unknown id → 404; malformed id → 400; bad JSON → 400; no session → 401", async () => {
    expect((await reportViaApi("B", "00000000-0000-0000-0000-000000000000", spam)).status).toBe(404);
    expect(await reportViaApi("B", "not-a-uuid", spam)).toEqual({ status: 400, body: { error: "invalid_style_id" } });
    const style = await createStyle("A");
    expect((await reportViaApi("B", style.id, null, "{not json")).body).toEqual({ error: "invalid_json" });
    expect(await reportViaApi(null, style.id, spam)).toEqual({ status: 401, body: { error: "unauthorized" } });
  });
});

describe("US-02 — auto-hide at 3 reports", () => {
  it("AC5: B, C, D → hidden, three distinct reporters, exactly one auto_hide by the system", async () => {
    const style = await createStyle("A");
    for (const who of ["B", "C", "D"] as const) await reportViaApi(who, style.id, spam);

    const state = await styleState(style.id);
    expect(state.status).toBe("hidden");
    expect(state.openReports.map((r) => r.reporter_user_id).sort()).toEqual(
      [TEST_USERS.B.id, TEST_USERS.C.id, TEST_USERS.D.id].sort(),
    );
    expect(state.actions).toEqual([
      { action: "auto_hide", actor_id: null, from_status: "under_review", to_status: "hidden" },
    ]);
  });

  it("AC5b (race): C and D report in parallel after B → both 201, hidden, exactly one auto_hide", async () => {
    const style = await createStyle("A");
    await reportViaApi("B", style.id, spam);
    const results = await Promise.all([reportViaApi("C", style.id, spam), reportViaApi("D", style.id, spam)]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);

    const state = await styleState(style.id);
    expect(state.status).toBe("hidden");
    expect(new Set(state.openReports.map((r) => r.reporter_user_id)).size).toBe(3);
    expect(state.actions.filter((a) => a.action === "auto_hide")).toHaveLength(1);
  });

  it("AC6: once hidden, a repeat (B) and a new reporter (M) both get 404 and nothing changes", async () => {
    const style = await createStyle("A");
    for (const who of ["B", "C", "D"] as const) await reportViaApi(who, style.id, spam);
    const before = await styleState(style.id);

    expect((await reportViaApi("B", style.id, spam)).status).toBe(404);
    expect((await reportViaApi("M", style.id, spam)).status).toBe(404);
    expect(await styleState(style.id)).toEqual(before);
  });
});

describe("US-02 — validation enforced by the database (direct RPC)", () => {
  async function rpcAsB(styleId: string, reason: string, comment: string | null) {
    const b = await signInAs("B");
    return b.rpc("report_style", { p_style_id: styleId, p_reason: reason, p_comment: comment ?? undefined });
  }

  it.each([
    ["other + NULL", "other", null],
    ["other + 9 chars", "other", "123456789"],
    ["other + 9 emoji", "other", "😀".repeat(9)],
    ["other + tabs only", "other", "\t\t\t"],
    ["spam + 501 chars", "spam", "x".repeat(501)],
    ["unknown reason", "boring", null],
  ])("AC7: rejects %s and stores nothing", async (_label, reason, comment) => {
    const style = await createStyle("A");
    const { error } = await rpcAsB(style.id, reason, comment);
    expect(error?.code).toBe("23514");
    const state = await styleState(style.id);
    expect(state).toMatchObject({ status: "active", openReports: [], actions: [] });
  });

  it.each([
    ["other + 10 chars", "other", "1234567890", "1234567890"],
    ["other + 10 emoji", "other", "😀".repeat(10), "😀".repeat(10)],
    ["spam + 500 chars", "spam", "x".repeat(500), "x".repeat(500)],
    ["edge whitespace trimmed, inner newline kept", "spam", "\t a\nb \n", "a\nb"],
  ])("AC7: accepts %s", async (_label, reason, comment, stored) => {
    const style = await createStyle("A");
    const { error } = await rpcAsB(style.id, reason, comment);
    expect(error).toBeNull();
    expect((await styleState(style.id)).openReports[0]?.comment).toBe(stored);
  });

  it("the HTTP layer applies the same limits (other + 9 emoji → 400, 10 → 201)", async () => {
    const style = await createStyle("A");
    expect((await reportViaApi("B", style.id, { reason: "other", comment: "😀".repeat(9) })).status).toBe(400);
    expect((await reportViaApi("B", style.id, { reason: "other", comment: "😀".repeat(10) })).status).toBe(201);
  });
});

describe("US-02 — permissions (direct REST, bypassing the app)", () => {
  it("AC11: the author cannot set moderation_status on insert or update; normal edits still work", async () => {
    const a = await signInAs("A");
    const style = await createStyle("A");

    const upd = await a.from("styles").update({ moderation_status: "hidden" }).eq("id", style.id);
    expect(upd.error).not.toBeNull();
    const ins = await a.from("styles").insert({
      name: "x",
      category: "item",
      prompt: "0123456789 prompt",
      user_id: TEST_USERS.A.id,
      moderation_status: "hidden",
    });
    expect(ins.error).not.toBeNull();

    const rename = await a.from("styles").update({ description: "nowy opis" }).eq("id", style.id);
    expect(rename.error).toBeNull();
    expect((await styleState(style.id)).status).toBe("active");
  });

  it("AC11: effective privileges — moderation columns and usage_count are not writable by API roles", async () => {
    const rows = await withSql(async (sql) => {
      const r = await sql.query<{ col: string; role: string; ins: boolean; upd: boolean }>(
        `select c as col, r as role,
                has_column_privilege(r, 'public.styles', c, 'INSERT') as ins,
                has_column_privilege(r, 'public.styles', c, 'UPDATE') as upd
           from unnest(array['moderation_status', 'moderation_version', 'usage_count']) as c,
                unnest(array['anon', 'authenticated']) as r`,
      );
      return r.rows;
    });
    expect(rows.every((row) => !row.ins && !row.upd)).toBe(true);
    expect(rows).toHaveLength(6);
  });

  it("AC11b: nobody writes style_reports directly, and B cannot see C's report", async () => {
    const style = await createStyle("A");
    await reportViaApi("C", style.id, spam);
    const b = await signInAs("B");

    const ins = await b
      .from("style_reports")
      .insert({ style_id: style.id, reporter_user_id: TEST_USERS.B.id, reason: "spam" });
    expect(ins.error).not.toBeNull();
    const del = await b.from("style_reports").delete().eq("style_id", style.id).select();
    expect(del.data ?? []).toEqual([]);
    expect((await b.from("style_reports").select("id").eq("style_id", style.id)).data).toEqual([]);
    expect((await styleState(style.id)).openReports).toHaveLength(1);
  });

  it("report_style is not executable by anon (no session)", async () => {
    if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error("SUPABASE_URL/KEY missing");
    const anon = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    const style = await createStyle("A");
    const { error } = await anon.rpc("report_style", { p_style_id: style.id, p_reason: "spam" });
    expect(error).not.toBeNull();

    const can = await withSql(async (sql) => {
      const r = await sql.query<{ anon: boolean; auth: boolean }>(
        `select has_function_privilege('anon', 'public.report_style(uuid,text,text)', 'EXECUTE') as anon,
                has_function_privilege('authenticated', 'public.report_style(uuid,text,text)', 'EXECUTE') as auth`,
      );
      return r.rows[0];
    });
    expect(can).toEqual({ anon: false, auth: true });
  });
});

describe("US-02 — library listing and visibility", () => {
  it("AC9: old columns are gone; reported_by_me is per user; is_system marks presets", async () => {
    const columns = await withSql(async (sql) => {
      const r = await sql.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'styles'",
      );
      return r.rows.map((row) => row.column_name);
    });
    expect(columns).not.toContain("is_reported");
    expect(columns).not.toContain("reporter_user_id");

    const style = await createStyle("A");
    await reportViaApi("B", style.id, spam);

    const find = async (who: "B" | "C" | "M") => (await listStylesViaApi(who)).find((s) => s.id === style.id);
    expect((await find("B"))?.reported_by_me).toBe(true);
    expect((await find("C"))?.reported_by_me).toBe(false);
    expect((await find("M"))?.reported_by_me).toBe(false);
    expect((await find("B"))?.moderation_status).toBeUndefined(); // not the author's business

    const presets = (await listStylesViaApi("B")).filter((s) => s.is_system);
    expect(presets.length).toBeGreaterThan(0);
  });

  it("AC12: a hidden style is invisible to B (API and REST) and visible to the author with its status", async () => {
    const style = await createStyle("A");
    for (const who of ["B", "C", "D"] as const) await reportViaApi(who, style.id, spam);

    expect((await listStylesViaApi("B")).some((s) => s.id === style.id)).toBe(false);
    const b = await signInAs("B");
    expect((await b.from("styles").select("id").eq("id", style.id)).data).toEqual([]);

    const mine = (await listStylesViaApi("A")).find((s) => s.id === style.id);
    expect(mine).toMatchObject({ is_mine: true, moderation_status: "hidden" });
  });

  it("migration: no style was left in a moderated state without reports (old flags discarded)", async () => {
    const orphaned = await withSql(async (sql) => {
      const r = await sql.query<{ n: string }>(
        `select count(*) as n from public.styles s
          where s.moderation_status <> 'active'
            and not exists (select 1 from public.style_reports r where r.style_id = s.id and r.status = 'open')`,
      );
      return Number(r.rows[0]?.n);
    });
    expect(orphaned).toBe(0);
  });
});
