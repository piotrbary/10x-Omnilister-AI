import { describe, it, expect, afterEach } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "astro:env/server";
import type { Database } from "@/types/database.generated";
import type { QueueItem } from "@/lib/moderation-queue";
import { signInAs, TEST_USERS, uniqueId, withSql } from "../setup";
import { cleanupStyles, createStyle, queueViaApi, reportViaApi } from "./helpers";

// US-03 (#16) — moderation queue. Real local Supabase, real sessions.
// Spec: context/changes/style-moderation/specs/US-03-moderation-queue.md §4
//
// The queue is global and other test files run in parallel, so assertions are made
// on this file's own fixtures (relative order, presence), never on the whole list.

const sqlSeeded = new Set<string>();

afterEach(async () => {
  await cleanupStyles();
  const ids = [...sqlSeeded];
  sqlSeeded.clear();
  if (ids.length) await withSql((sql) => sql.query("delete from public.styles where id = any($1::uuid[])", [ids]));
});

const idsOf = (items: QueueItem[], mine: string[]) => items.map((i) => i.id).filter((id) => mine.includes(id));

/** Fetches every page of a tab as M, following next_offset. */
async function wholeQueue(status: "under_review" | "hidden") {
  const items: QueueItem[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const res = await queueViaApi("M", `?status=${status}&offset=${offset}`);
    expect(res.status).toBe(200);
    items.push(...res.body.items);
    offset = res.body.next_offset;
  }
  return items;
}

describe("US-03 AC1 — ordering and tabs", () => {
  it("under_review is ordered by open reports, then oldest report; a hidden style is not there", async () => {
    const [s1, s2, s3, s4] = [
      await createStyle("A"),
      await createStyle("A"),
      await createStyle("A"),
      await createStyle("A"),
    ];
    // Controlled order: S1's first report is older than S2's.
    for (const who of ["B", "C"] as const) await reportViaApi(who, s1.id, { reason: "spam" });
    for (const who of ["B", "C"] as const) await reportViaApi(who, s2.id, { reason: "spam" });
    await reportViaApi("B", s3.id, { reason: "spam" });
    for (const who of ["B", "C", "D"] as const) await reportViaApi(who, s4.id, { reason: "spam" }); // auto-hide

    const mine = [s1.id, s2.id, s3.id, s4.id];
    expect(idsOf(await wholeQueue("under_review"), mine)).toEqual([s1.id, s2.id, s3.id]);
    expect(idsOf(await wholeQueue("hidden"), mine)).toEqual([s4.id]); // AC1b
  });

  it("AC1d: a hidden style without open reports has 0 / null / [] and comes after every reported one", async () => {
    const id = await withSql(async (sql) => {
      const r = await sql.query<{ id: string }>(
        `insert into public.styles (name, category, prompt, is_public, user_id, moderation_status)
         values ($1, 'item', 'Neutral background, keep every product detail unchanged.', true, $2, 'hidden')
         returning id`,
        [uniqueId("hidden0"), TEST_USERS.A.id],
      );
      return r.rows[0].id;
    });
    sqlSeeded.add(id);

    const hidden = await wholeQueue("hidden");
    const index = hidden.findIndex((i) => i.id === id);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(hidden[index]).toMatchObject({ open_reports: 0, oldest_report_at: null, reports: [] });
    expect(hidden.slice(index).every((i) => i.open_reports === 0)).toBe(true);
  });
});

describe("US-03 AC1c — page boundary (limit + 1)", () => {
  it("101 top-priority styles → 100 + X-Truncated + next_offset=100; offset=100 returns the 101st", async () => {
    // Seeded with 3 open reports each (direct SQL skips auto-hide). Through the RPC an
    // under_review style never has more than 2, so these 101 rank above anything a
    // parallel test creates, and their order is fixed by the report timestamps.
    const seeded = await withSql(async (sql) => {
      const r = await sql.query<{ id: string }>(
        `with s as (
           insert into public.styles (name, category, prompt, is_public, user_id, moderation_status)
           select $1 || '-' || g, 'item', 'Neutral background, keep every product detail unchanged.', true, $2, 'under_review'
             from generate_series(1, 101) g
           returning id, name
         ), ins as (
           insert into public.style_reports (style_id, reporter_user_id, reason, created_at)
           select s.id, u.uid, 'spam',
                  timestamptz '2000-01-01' + (split_part(s.name, '-', 4)::int * interval '1 second')
             from s cross join unnest($3::uuid[]) as u(uid)
         )
         select id from s order by split_part(name, '-', 4)::int`,
        [uniqueId("page"), TEST_USERS.A.id, [TEST_USERS.B.id, TEST_USERS.C.id, TEST_USERS.D.id]],
      );
      return r.rows.map((row) => row.id);
    });
    seeded.forEach((id) => sqlSeeded.add(id));

    const first = await queueViaApi("M", "?status=under_review");
    expect(first.status).toBe(200);
    expect(first.body.items).toHaveLength(100);
    expect(first.body.items.map((i) => i.id)).toEqual(seeded.slice(0, 100));
    expect(first.truncatedHeader).toBe("true");
    expect(first.body.next_offset).toBe(100);

    const second = await queueViaApi("M", "?status=under_review&offset=100");
    expect(second.status).toBe(200);
    expect(second.body.items[0]?.id).toBe(seeded[100]);
    // Far fewer than 100 other under_review styles exist in a test run.
    expect(second.truncatedHeader).toBeNull();
    expect(second.body.next_offset).toBeNull();
  });
});

describe("US-03 AC2 — what a queue item contains (and does not)", () => {
  it("positive fields match the fixtures; no user_id / reporter id / email anywhere", async () => {
    const s1 = await createStyle("A", { prompt: "Studio light, keep the product unchanged." });
    await reportViaApi("B", s1.id, { reason: "hallucination", comment: "dodaje skórzane fotele" });
    await reportViaApi("C", s1.id, { reason: "other", comment: "prompt zmienia kolor produktu" });

    const res = await queueViaApi("M", "?status=under_review");
    const item = res.body.items.find((i) => i.id === s1.id);
    expect(item).toMatchObject({
      name: s1.name,
      category: "item",
      prompt: "Studio light, keep the product unchanged.",
      author_short_id: TEST_USERS.A.id.slice(0, 8),
      moderation_status: "under_review",
      open_reports: 2,
    });
    expect(typeof item?.version).toBe("number");
    expect(item?.reports.map((r) => [r.reason, r.comment])).toEqual([
      ["hallucination", "dodaje skórzane fotele"],
      ["other", "prompt zmienia kolor produktu"],
    ]);

    expect(res.raw).not.toContain('"user_id"');
    expect(res.raw).not.toContain("reporter_user_id");
    expect(res.raw).not.toContain("@");
    for (const who of Object.values(TEST_USERS)) expect(res.raw).not.toContain(who.id);
  });

  it("AC2b: M reads no one's reports and no private active style through REST", async () => {
    const reported = await createStyle("A");
    await reportViaApi("B", reported.id, { reason: "spam" });
    const privateStyle = await createStyle("A", { isPublic: false });

    const m = await signInAs("M");
    const reports = await m.from("style_reports").select("*");
    expect(reports.error).toBeNull();
    expect(reports.data).toEqual([]);

    const styles = await m.from("styles").select("id").eq("id", privateStyle.id);
    expect(styles.error).toBeNull();
    expect(styles.data).toEqual([]);
  });

  it("AC2c: a reported style made private stays in the queue but not in REST for M", async () => {
    const style = await createStyle("A");
    await reportViaApi("B", style.id, { reason: "spam" });
    const a = await signInAs("A");
    const { error } = await a.from("styles").update({ is_public: false }).eq("id", style.id);
    expect(error).toBeNull();

    expect((await wholeQueue("under_review")).some((i) => i.id === style.id)).toBe(true);
    const m = await signInAs("M");
    expect((await m.from("styles").select("id").eq("id", style.id)).data).toEqual([]);
  });

  it("AC2d: anon REST sees only public non-hidden styles and cannot call moderation_queue", async () => {
    const hidden = await createStyle("A");
    for (const who of ["B", "C", "D"] as const) await reportViaApi(who, hidden.id, { reason: "spam" });

    if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error("SUPABASE_URL/KEY missing");
    const anon = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anon.from("styles").select("id, is_public, moderation_status");
    expect(error).toBeNull();
    expect(data?.every((s) => s.is_public && s.moderation_status !== "hidden")).toBe(true);
    expect(data?.some((s) => s.id === hidden.id)).toBe(false);

    const rpc = await anon.rpc("moderation_queue");
    expect(rpc.error).not.toBeNull();
    expect(rpc.data).toBeNull();
  });
});

describe("US-03 AC3 — who may read the queue (permission test)", () => {
  it("seller A → 403, guest → 401, A calling the RPC directly → forbidden", async () => {
    expect((await queueViaApi("A")).status).toBe(403);
    expect((await queueViaApi("A")).body).toEqual({ error: "forbidden" });
    expect((await queueViaApi(null)).status).toBe(401);

    const a = await signInAs("A");
    const { data, error } = await a.rpc("moderation_queue");
    expect(data).toBeNull();
    expect(error?.message).toBe("forbidden");
  });

  it("A forging locals.role = moderator is still refused by the RPC", async () => {
    // Defence in depth: even if the handler-level check were bypassed, the DB decides.
    const { GET } = await import("@/pages/api/moderation/queue");
    const { cookieHeaderFor } = await import("../setup");
    const request = new Request("http://localhost/api/moderation/queue", {
      headers: { Cookie: await cookieHeaderFor("A") },
    });
    const res = await GET({
      request,
      url: new URL(request.url),
      cookies: { get: () => undefined, set: () => undefined, delete: () => undefined, has: () => false },
      locals: { user: { id: TEST_USERS.A.id }, role: "moderator" },
    } as never);
    expect(res.status).toBe(403);
  });

  it("invalid query → 400 with a stable error code", async () => {
    expect((await queueViaApi("M", "?status=active")).body).toEqual({ error: "invalid_status" });
    expect((await queueViaApi("M", "?offset=-1")).body).toEqual({ error: "invalid_offset" });
  });
});
