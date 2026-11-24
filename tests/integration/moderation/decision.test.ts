import { describe, it, expect, afterEach } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "astro:env/server";
import type { Database } from "@/types/database.generated";
import { signInAs, TEST_USERS, uniqueId, withSql, type TestUser } from "../setup";
import {
  cleanupStyles,
  createStyle,
  decideViaApi,
  listStylesViaApi,
  queueViaApi,
  reportViaApi,
  styleState,
  SYSTEM_STYLE_ID,
} from "./helpers";

// US-04 (#17) — moderator decision (hide / restore). Real local Supabase, real sessions.
// Spec: context/changes/style-moderation/specs/US-04-moderation-decision.md §6
// Every refused request (400/403/404/409) is checked against a DB snapshot taken before it.

afterEach(cleanupStyles);

const REPORTERS: TestUser[] = ["B", "C", "D"];

/** A's public style with `reports` open reports (3 → auto-hidden). Returns id + current version. */
async function styleWithReports(reports: number) {
  const style = await createStyle("A");
  for (const who of REPORTERS.slice(0, reports)) await reportViaApi(who, style.id, { reason: "spam" });
  const state = await styleState(style.id);
  return { ...style, version: state.version, status: state.status };
}

async function actionsOf(styleId: string) {
  return withSql(async (sql) => {
    const r = await sql.query<{
      action: string;
      actor_id: string | null;
      from_status: string;
      to_status: string;
      style_name: string;
      style_owner_id: string | null;
      note: string | null;
    }>(
      `select action, actor_id, from_status, to_status, style_name, style_owner_id, note
         from public.moderation_actions where style_id = $1 order by created_at`,
      [styleId],
    );
    return r.rows;
  });
}

async function reportStatuses(styleId: string) {
  return withSql(async (sql) => {
    const r = await sql.query<{ status: string; resolved: boolean }>(
      "select status, resolved_at is not null as resolved from public.style_reports where style_id = $1 order by created_at",
      [styleId],
    );
    return r.rows;
  });
}

const moderatorRpc = async () => signInAs("M");

describe("US-04 AC1/AC2 — allowed decisions", () => {
  it("AC1: M hides an under_review style (5-char note) → hidden, audit entry with name snapshot", async () => {
    const s = await styleWithReports(1);
    const res = await decideViaApi("M", s.id, { action: "hide", version: s.version, note: "spam!" });
    expect(res).toEqual({ status: 200, body: { from: "under_review", to: "hidden" } });

    expect((await styleState(s.id)).status).toBe("hidden");
    expect(await actionsOf(s.id)).toEqual([
      {
        action: "hide",
        actor_id: TEST_USERS.M.id,
        from_status: "under_review",
        to_status: "hidden",
        style_name: s.name,
        style_owner_id: TEST_USERS.A.id,
        note: "spam!",
      },
    ]);
  });

  it("AC2a: M restores under_review (1 report) → active, 0 open reports, restore entry", async () => {
    const s = await styleWithReports(1);
    const res = await decideViaApi("M", s.id, { action: "restore", version: s.version });
    expect(res).toEqual({ status: 200, body: { from: "under_review", to: "active" } });

    const state = await styleState(s.id);
    expect(state.status).toBe("active");
    expect(state.openReports).toEqual([]);
    expect((await actionsOf(s.id)).map((a) => [a.action, a.actor_id, a.note])).toEqual([
      ["restore", TEST_USERS.M.id, null],
    ]);
  });

  it("AC2b: M restores hidden (3 reports) → active, reports resolved, B may report again (201)", async () => {
    const s = await styleWithReports(3);
    expect(s.status).toBe("hidden");
    const res = await decideViaApi("M", s.id, { action: "restore", version: s.version, note: "fałszywe zgłoszenia" });
    expect(res).toEqual({ status: 200, body: { from: "hidden", to: "active" } });

    expect((await styleState(s.id)).status).toBe("active");
    expect(await reportStatuses(s.id)).toEqual([
      { status: "resolved", resolved: true },
      { status: "resolved", resolved: true },
      { status: "resolved", resolved: true },
    ]);
    expect((await reportViaApi("B", s.id, { reason: "spam" })).status).toBe(201);
  });
});

describe("US-04 AC3 — refused decisions leave the DB untouched", () => {
  it("AC3: restore on active, hide on hidden, hide on active → 409 invalid_transition", async () => {
    const active = await styleWithReports(0);
    const hidden = await styleWithReports(3);
    for (const [s, action] of [
      [active, "restore"],
      [hidden, "hide"],
      [active, "hide"],
    ] as const) {
      const before = await styleState(s.id);
      const res = await decideViaApi("M", s.id, { action, version: s.version, note: "powód decyzji" });
      expect(res).toEqual({ status: 409, body: { error: "invalid_transition" } });
      expect(await styleState(s.id)).toEqual(before);
    }
  });

  it("AC3b: RPC input boundaries (NULLs, note length in code points, system style)", async () => {
    const s = await styleWithReports(1);
    const m = await moderatorRpc();
    const before = await styleState(s.id);
    const call = (args: { p_action: string | null; p_expected_version: number | null; p_note?: string | null }) =>
      m.rpc("moderate_style", { p_style_id: s.id, ...args } as never);

    const refused: [string, Parameters<typeof call>[0], string][] = [
      ["action NULL", { p_action: null, p_expected_version: s.version }, "invalid_action"],
      ["version NULL", { p_action: "restore", p_expected_version: null }, "invalid_input"],
      ["hide, note NULL", { p_action: "hide", p_expected_version: s.version, p_note: null }, "invalid_note"],
      ["hide, 5 tabs", { p_action: "hide", p_expected_version: s.version, p_note: "\t\t\t\t\t" }, "invalid_note"],
      ["hide, 4 chars", { p_action: "hide", p_expected_version: s.version, p_note: "abcd" }, "invalid_note"],
      [
        "hide, 1001 chars",
        { p_action: "hide", p_expected_version: s.version, p_note: "x".repeat(1001) },
        "invalid_note",
      ],
      ["hide, 4 emoji", { p_action: "hide", p_expected_version: s.version, p_note: "🙂🙂🙂🙂" }, "invalid_note"],
    ];
    for (const [label, args, message] of refused) {
      const { error } = await call(args);
      expect(error?.message, label).toBe(message);
    }
    expect(await styleState(s.id)).toEqual(before);

    const ok = await call({ p_action: "hide", p_expected_version: s.version, p_note: "🙂🙂🙂🙂🙂" });
    expect(ok.error).toBeNull();
    expect(ok.data).toEqual({ from: "under_review", to: "hidden" });

    const system = await m.rpc("moderate_style", {
      p_style_id: await SYSTEM_STYLE_ID(),
      p_action: "restore",
      p_expected_version: 0,
    });
    expect(system.error?.message).toBe("style_not_found");
  });

  it("AC3c: someone else's private active style and a random UUID give the same 404 (HTTP and RPC)", async () => {
    const privateStyle = await createStyle("A", { isPublic: false });
    const random = crypto.randomUUID();
    const body = { action: "restore", version: 0 };
    const a = await decideViaApi("M", privateStyle.id, body);
    const b = await decideViaApi("M", random, body);
    expect(a).toEqual({ status: 404, body: { error: "style_not_found" } });
    expect(b).toEqual(a);

    const m = await moderatorRpc();
    for (const id of [privateStyle.id, random]) {
      const { error } = await m.rpc("moderate_style", { p_style_id: id, p_action: "restore", p_expected_version: 0 });
      expect(error?.message).toBe("style_not_found");
    }
  });

  it("AC3d: full response bodies for every error class", async () => {
    const s = await styleWithReports(1);
    expect(await decideViaApi("M", s.id, { action: "hide", version: s.version })).toEqual({
      status: 400,
      body: { error: "invalid_input" },
    });
    expect(await decideViaApi("M", s.id, { action: "delete", version: s.version })).toEqual({
      status: 400,
      body: { error: "invalid_input" },
    });
    expect(await decideViaApi("M", s.id, { action: "restore", version: -1 })).toEqual({
      status: 400,
      body: { error: "invalid_input" },
    });
    expect(await decideViaApi("M", "not-a-uuid", { action: "restore", version: 0 })).toEqual({
      status: 400,
      body: { error: "invalid_style_id" },
    });
    expect(await decideViaApi("M", s.id, null, "{oops")).toEqual({ status: 400, body: { error: "invalid_json" } });
    expect(await decideViaApi("M", crypto.randomUUID(), { action: "restore", version: 0 })).toEqual({
      status: 404,
      body: { error: "style_not_found" },
    });
    expect(await decideViaApi("M", s.id, { action: "restore", version: s.version + 7 })).toEqual({
      status: 409,
      body: { error: "stale_version" },
    });
    const active = await styleWithReports(0);
    expect(await decideViaApi("M", active.id, { action: "restore", version: active.version })).toEqual({
      status: 409,
      body: { error: "invalid_transition" },
    });
  });

  it("AC3e: the author edits the prompt after M loaded the queue → 409 stale_version", async () => {
    const s = await styleWithReports(1);
    const item = (await queueViaApi("M", "?status=under_review")).body.items.find((i) => i.id === s.id);
    expect(item?.version).toBe(s.version);

    const a = await signInAs("A");
    const { error } = await a
      .from("styles")
      .update({ prompt: "Edited after the report, keep it neutral." })
      .eq("id", s.id);
    expect(error).toBeNull();

    const before = await styleState(s.id);
    expect(await decideViaApi("M", s.id, { action: "hide", version: item?.version, note: "stara wersja" })).toEqual({
      status: 409,
      body: { error: "stale_version" },
    });
    expect(await styleState(s.id)).toEqual(before);
  });

  it("AC3f: anon cannot execute moderate_style (call and effective privilege)", async () => {
    const s = await styleWithReports(1);
    if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error("SUPABASE_URL/KEY missing");
    const anon = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await anon.rpc("moderate_style", {
      p_style_id: s.id,
      p_action: "restore",
      p_expected_version: s.version,
    });
    expect(error).not.toBeNull();

    const can = await withSql(async (sql) => {
      const r = await sql.query<{ anon: boolean; auth: boolean }>(
        `select has_function_privilege('anon', 'public.moderate_style(uuid,text,integer,text)', 'EXECUTE') as anon,
                has_function_privilege('authenticated', 'public.moderate_style(uuid,text,integer,text)', 'EXECUTE') as auth`,
      );
      return r.rows[0];
    });
    expect(can).toEqual({ anon: false, auth: true });
  });
});

describe("US-04 AC4 — only moderators decide (permission test)", () => {
  it("author A and seller B → 403; A calling the RPC → forbidden; nothing changes", async () => {
    const s = await styleWithReports(1);
    const before = await styleState(s.id);
    for (const who of ["A", "B"] as const) {
      expect(await decideViaApi(who, s.id, { action: "restore", version: s.version })).toEqual({
        status: 403,
        body: { error: "forbidden" },
      });
    }
    expect((await decideViaApi(null, s.id, { action: "restore", version: s.version })).status).toBe(401);

    const a = await signInAs("A");
    const { error } = await a.rpc("moderate_style", {
      p_style_id: s.id,
      p_action: "restore",
      p_expected_version: s.version,
    });
    expect(error?.message).toBe("forbidden");
    expect(await styleState(s.id)).toEqual(before);
  });
});

describe("US-04 AC5/AC6 — visibility after hiding; the author cannot undo it", () => {
  it("AC5: B no longer sees the style (API and REST); A sees it as hidden; M sees it in 'hidden'", async () => {
    const s = await styleWithReports(1);
    expect((await decideViaApi("M", s.id, { action: "hide", version: s.version, note: "narusza zasady" })).status).toBe(
      200,
    );

    expect((await listStylesViaApi("B")).some((x) => x.id === s.id)).toBe(false);
    const b = await signInAs("B");
    expect((await b.from("styles").select("id").eq("id", s.id)).data).toEqual([]);

    expect((await listStylesViaApi("A")).find((x) => x.id === s.id)).toMatchObject({ moderation_status: "hidden" });

    const hidden = (await queueViaApi("M", "?status=hidden")).body.items;
    expect(hidden.some((i) => i.id === s.id)).toBe(true);
  });

  it("AC6: A cannot set moderation_status through REST (update or insert)", async () => {
    const s = await styleWithReports(3);
    const a = await signInAs("A");
    const upd = await a.from("styles").update({ moderation_status: "active" }).eq("id", s.id);
    expect(upd.error).not.toBeNull();
    const ins = await a.from("styles").insert({
      name: uniqueId("forged"),
      category: "item",
      prompt: "Neutral background, keep every product detail unchanged.",
      user_id: TEST_USERS.A.id,
      moderation_status: "active",
    });
    expect(ins.error).not.toBeNull();
    expect((await styleState(s.id)).status).toBe("hidden");
  });
});

describe("US-04 AC7 — concurrent decisions from the same view", () => {
  for (const pair of [
    ["hide", "hide"],
    ["hide", "restore"],
    ["restore", "hide"],
  ] as const) {
    it(`${pair[0]} + ${pair[1]} with the same version → one 200, one 409, one audit entry`, async () => {
      const s = await styleWithReports(1);
      const results = await Promise.all(
        pair.map((action) => decideViaApi("M", s.id, { action, version: s.version, note: "równoległa decyzja" })),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(results.find((r) => r.status === 409)?.body).toEqual({ error: "stale_version" });
      expect(await actionsOf(s.id)).toHaveLength(1);
    });
  }

  it("AC7b: restore → new report (under_review again) → decision with the old version → 409 stale_version", async () => {
    const s = await styleWithReports(1);
    expect((await decideViaApi("M", s.id, { action: "restore", version: s.version })).status).toBe(200);
    await reportViaApi("C", s.id, { reason: "spam" });
    expect((await styleState(s.id)).status).toBe("under_review");

    expect(await decideViaApi("M", s.id, { action: "hide", version: s.version, note: "stara wersja" })).toEqual({
      status: 409,
      body: { error: "stale_version" },
    });
  });
});

describe("US-04 AC8 — the audit log outlives the style and the moderator account", () => {
  it("entries keep style_id / style_name after the style is deleted and actor_id after the account is", async () => {
    // A throwaway moderator, so deleting the account does not touch the seeded M.
    const email = `${uniqueId("mod")}@test.local`;
    if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error("SUPABASE_URL/KEY missing");
    const mod = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signUp, error: signUpError } = await mod.auth.signUp({ email, password: "testpass123" });
    if (signUpError || !signUp.user) throw new Error(`signUp failed: ${signUpError?.message ?? "no user"}`);
    const modId = signUp.user.id;
    try {
      await withSql((sql) => sql.query("update public.profiles set role = 'moderator' where id = $1", [modId]));

      const s = await styleWithReports(1);
      const hide = await mod.rpc("moderate_style", {
        p_style_id: s.id,
        p_action: "hide",
        p_expected_version: s.version,
        p_note: "pierwsza decyzja",
      });
      expect(hide.error).toBeNull();
      const v2 = (await styleState(s.id)).version;
      const restore = await mod.rpc("moderate_style", {
        p_style_id: s.id,
        p_action: "restore",
        p_expected_version: v2,
      });
      expect(restore.error).toBeNull();

      const a = await signInAs("A");
      await a.from("styles").delete().eq("id", s.id);
      await withSql((sql) => sql.query("delete from auth.users where id = $1", [modId]));

      expect((await actionsOf(s.id)).map((x) => [x.action, x.actor_id, x.style_name])).toEqual([
        ["hide", modId, s.name],
        ["restore", modId, s.name],
      ]);
    } finally {
      await withSql((sql) => sql.query("delete from auth.users where id = $1", [modId]));
    }
  });
});
