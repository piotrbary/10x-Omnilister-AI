import type { APIContext } from "astro";
import { POST as reportHandler } from "@/pages/api/styles/[styleId]/report";
import { GET as listStylesHandler } from "@/pages/api/styles/index";
import { GET as queueHandler } from "@/pages/api/moderation/queue";
import type { QueueResponse } from "@/lib/moderation-queue";
import { POST as decisionHandler } from "@/pages/api/moderation/styles/[styleId]/decision";
import { cookieHeaderFor, signInAs, TEST_USERS, uniqueId, withSql, type TestUser } from "../setup";

// Shared fixtures for the style-moderation integration tests (epic E-01).

const noopCookies = { get: () => undefined, set: () => undefined, delete: () => undefined, has: () => false };

const createdStyles = new Set<string>();

/** Creates a style owned by `owner` (public by default) and tracks it for cleanup. */
export async function createStyle(owner: TestUser, opts: { isPublic?: boolean; prompt?: string } = {}) {
  const client = await signInAs(owner);
  const { data, error } = await client
    .from("styles")
    .insert({
      name: uniqueId("style"),
      category: "item",
      prompt: opts.prompt ?? "Neutral background, keep every product detail unchanged.",
      is_public: opts.isPublic ?? true,
      user_id: TEST_USERS[owner].id,
    })
    .select("id, name")
    .single();
  if (error) throw new Error(`createStyle failed: ${error.message}`);
  createdStyles.add(data.id);
  return data;
}

/** Removes every style created via createStyle plus its audit rows (no FK there). */
export async function cleanupStyles() {
  const ids = [...createdStyles];
  createdStyles.clear();
  if (ids.length === 0) return;
  await withSql(async (sql) => {
    await sql.query("delete from public.moderation_actions where style_id = any($1::uuid[])", [ids]);
    await sql.query("delete from public.styles where id = any($1::uuid[])", [ids]); // reports cascade
  });
}

/** Calls POST /api/styles/[styleId]/report through the real handler with a real session cookie. */
export async function reportViaApi(who: TestUser | null, styleId: string, body: unknown, rawBody?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (who) headers.set("Cookie", await cookieHeaderFor(who));
  const request = new Request(`http://localhost/api/styles/${styleId}/report`, {
    method: "POST",
    headers,
    body: rawBody ?? JSON.stringify(body),
  });
  const res = await reportHandler({
    request,
    params: { styleId },
    cookies: noopCookies,
    locals: { user: who ? { id: TEST_USERS[who].id } : null },
  } as unknown as APIContext);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

export interface ListedStyle {
  id: string;
  is_mine: boolean;
  is_system: boolean;
  reported_by_me: boolean;
  moderation_status?: string;
}

/** Calls GET /api/styles?category=item through the real handler. */
export async function listStylesViaApi(who: TestUser): Promise<ListedStyle[]> {
  const request = new Request("http://localhost/api/styles?category=item", {
    headers: { Cookie: await cookieHeaderFor(who) },
  });
  const res = await listStylesHandler({
    request,
    url: new URL(request.url),
    cookies: noopCookies,
    locals: { user: { id: TEST_USERS[who].id } },
  } as unknown as APIContext);
  if (res.status !== 200) throw new Error(`GET /api/styles → ${res.status}`);
  return ((await res.json()) as { styles: ListedStyle[] }).styles;
}

/**
 * Calls GET /api/moderation/queue through the real handler with a real session.
 * `role` mirrors what the middleware puts in locals (it reads profiles.role).
 */
export async function queueViaApi(who: TestUser | null, query = "") {
  const headers = new Headers();
  if (who) headers.set("Cookie", await cookieHeaderFor(who));
  const request = new Request(`http://localhost/api/moderation/queue${query}`, { headers });
  const res = await queueHandler({
    request,
    url: new URL(request.url),
    cookies: noopCookies,
    locals: who ? { user: { id: TEST_USERS[who].id }, role: who === "M" ? "moderator" : "user" } : { user: null },
  } as unknown as APIContext);
  return {
    status: res.status,
    truncatedHeader: res.headers.get("X-Truncated"),
    raw: await res.text(),
    get body() {
      return JSON.parse(this.raw) as QueueResponse & { error?: string };
    },
  };
}

/** Calls POST /api/moderation/styles/[styleId]/decision through the real handler with a real session. */
export async function decideViaApi(who: TestUser | null, styleId: string, body: unknown, rawBody?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (who) headers.set("Cookie", await cookieHeaderFor(who));
  const request = new Request(`http://localhost/api/moderation/styles/${styleId}/decision`, {
    method: "POST",
    headers,
    body: rawBody ?? JSON.stringify(body),
  });
  const res = await decisionHandler({
    request,
    params: { styleId },
    cookies: noopCookies,
    locals: who ? { user: { id: TEST_USERS[who].id }, role: who === "M" ? "moderator" : "user" } : { user: null },
  } as unknown as APIContext);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/** Ground truth straight from the DB (bypasses RLS). */
export async function styleState(styleId: string) {
  return withSql(async (sql) => {
    const style = await sql.query<{ moderation_status: string; moderation_version: number }>(
      "select moderation_status, moderation_version from public.styles where id = $1",
      [styleId],
    );
    const reports = await sql.query<{ reporter_user_id: string; reason: string; comment: string | null }>(
      "select reporter_user_id, reason, comment from public.style_reports where style_id = $1 and status = 'open' order by created_at",
      [styleId],
    );
    const actions = await sql.query<{
      action: string;
      actor_id: string | null;
      from_status: string;
      to_status: string;
    }>(
      "select action, actor_id, from_status, to_status from public.moderation_actions where style_id = $1 order by created_at",
      [styleId],
    );
    return {
      status: style.rows[0]?.moderation_status,
      version: style.rows[0]?.moderation_version,
      openReports: reports.rows,
      actions: actions.rows,
    };
  });
}

export const SYSTEM_STYLE_ID = async (): Promise<string> =>
  withSql(async (sql) => {
    const r = await sql.query<{ id: string }>("select id from public.styles where user_id is null limit 1");
    const id = r.rows[0]?.id;
    if (!id) throw new Error("no system preset style seeded");
    return id;
  });
