import { describe, it, expect, afterAll } from "vitest";
import type { APIContext, MiddlewareNext } from "astro";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "astro:env/server";
import { onRequest } from "@/middleware";
import type { Database } from "@/types/database.generated";
import { cookieHeaderFor, signInAs, TEST_USERS, uniqueId, withSql, type TestUser } from "../setup";

// US-01 (#14) — moderator role. Real local Supabase, real sessions, no mocks.
// Spec: context/changes/style-moderation/specs/US-01-moderator-role.md §5

const noopCookies = { get: () => undefined, set: () => undefined, delete: () => undefined, has: () => false };

function middlewareCtx(path: string, cookie?: string): APIContext {
  const headers = new Headers(cookie ? { Cookie: cookie } : {});
  return {
    request: new Request(`http://localhost${path}`, { headers }),
    url: new URL(`http://localhost${path}`),
    cookies: noopCookies,
    locals: {},
    redirect: (to: string) => new Response(null, { status: 302, headers: { Location: to } }),
  } as unknown as APIContext;
}

const next: MiddlewareNext = () => Promise.resolve(new Response("ok", { status: 200 }));

async function run(path: string, who?: TestUser) {
  const ctx = middlewareCtx(path, who ? await cookieHeaderFor(who) : undefined);
  const res = (await onRequest(ctx, next)) as Response;
  return { res, locals: ctx.locals };
}

describe("US-01 AC1 — new users get role 'user'", () => {
  const email = `${uniqueId("role")}@test.local`;

  afterAll(async () => {
    await withSql((sql) => sql.query("delete from auth.users where email = $1", [email]));
  });

  it("a freshly registered user has a profile with role = 'user'", async () => {
    if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error("SUPABASE_URL/KEY missing");
    const client = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // enable_confirmations = false locally → signUp returns a session straight away.
    const { data: signUp, error: signUpError } = await client.auth.signUp({ email, password: "testpass123" });
    expect(signUpError).toBeNull();
    expect(signUp.session).not.toBeNull();

    const { data, error } = await client
      .from("profiles")
      .select("id, role")
      .eq("id", signUp.user?.id ?? "")
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ id: signUp.user?.id, role: "user" });
  });
});

describe("US-01 AC2 — a user cannot promote themselves", () => {
  it("REST update of own role is rejected and the role stays 'user'", async () => {
    const a = await signInAs("A");
    const { error } = await a.from("profiles").update({ role: "moderator" }).eq("id", TEST_USERS.A.id);
    expect(error).not.toBeNull(); // permission denied (privilege revoked), not a silent 0-row update

    const { data } = await a.from("profiles").select("role").eq("id", TEST_USERS.A.id).single();
    expect(data?.role).toBe("user");
  });

  it("authenticated has no INSERT/UPDATE privilege on profiles.role (holds even if an UPDATE policy is added later)", async () => {
    const rows = await withSql(async (sql) => {
      const r = await sql.query<{ role: string; ins: boolean; upd: boolean }>(
        `select r as role,
                has_column_privilege(r, 'public.profiles', 'role', 'INSERT') as ins,
                has_column_privilege(r, 'public.profiles', 'role', 'UPDATE') as upd
           from unnest(array['anon', 'authenticated']) as r`,
      );
      return r.rows;
    });
    expect(rows).toEqual([
      { role: "anon", ins: false, upd: false },
      { role: "authenticated", ins: false, upd: false },
    ]);
  });
});

describe("US-01 AC3/AC4 — moderator routes in middleware (real sessions)", () => {
  it("user A gets 403 on the page and 403 JSON on the API; role is resolved from the DB", async () => {
    const page = await run("/moderation", "A");
    expect(page.res.status).toBe(403);
    expect(page.locals.role).toBe("user");

    const api = await run("/api/moderation/queue", "A");
    expect(api.res.status).toBe(403);
    expect(await api.res.json()).toEqual({ error: "forbidden" });
  });

  it("moderator M passes through and locals.role = 'moderator'", async () => {
    const { res, locals } = await run("/moderation", "M");
    expect(res.status).toBe(200);
    expect(locals.role).toBe("moderator");
  });

  it("a guest is redirected from the page and gets 401 from the API", async () => {
    const page = await run("/moderation");
    expect(page.res.status).toBe(302);
    expect(page.res.headers.get("Location")).toBe("/auth/signin");

    const api = await run("/api/moderation/queue");
    expect(api.res.status).toBe(401);
    expect(await api.res.json()).toEqual({ error: "unauthorized" });
  });

  it("route matching respects path boundaries (/moderationx is not a moderator route)", async () => {
    const { res } = await run("/moderationx", "A");
    expect(res.status).toBe(200);
  });
});

describe("US-01 AC5 — moderator sees none of a seller's private data (permission test)", () => {
  const created: string[] = [];

  afterAll(async () => {
    const a = await signInAs("A");
    for (const id of created) await a.from("objects").delete().eq("id", id); // photos + transformations cascade
  });

  it("objects / photos / transformations of user A are invisible to M", async () => {
    const a = await signInAs("A");
    const { data: object, error: objErr } = await a
      .from("objects")
      .insert({ name: uniqueId("us01"), user_id: TEST_USERS.A.id })
      .select("id")
      .single();
    if (objErr) throw new Error(objErr.message);
    created.push(object.id);

    const { data: photo, error: photoErr } = await a
      .from("photos")
      .insert({
        object_id: object.id,
        user_id: TEST_USERS.A.id,
        original_url: `${TEST_USERS.A.id}/${object.id}/p.png`,
        file_size_bytes: 1,
        mime_type: "image/png",
      })
      .select("id")
      .single();
    if (photoErr) throw new Error(photoErr.message);

    const { data: tr, error: trErr } = await a
      .from("transformations")
      .insert({ object_id: object.id, photo_id: photo.id, user_id: TEST_USERS.A.id, style_name: "studio", prompt: "p" })
      .select("id")
      .single();
    if (trErr) throw new Error(trErr.message);

    // Sanity: the owner sees all three, so an empty result below is not an empty table.
    expect((await a.from("objects").select("id").eq("id", object.id)).data).toHaveLength(1);
    expect((await a.from("photos").select("id").eq("id", photo.id)).data).toHaveLength(1);
    expect((await a.from("transformations").select("id").eq("id", tr.id)).data).toHaveLength(1);

    const m = await signInAs("M");
    for (const [table, id] of [
      ["objects", object.id],
      ["photos", photo.id],
      ["transformations", tr.id],
    ] as const) {
      const { data, error } = await m.from(table).select("id").eq("id", id);
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }
  });
});

describe("US-01 — DB helpers", () => {
  it("is_moderator() is true only for M, and not callable by anon", async () => {
    const m = await signInAs("M");
    const a = await signInAs("A");
    expect((await m.rpc("is_moderator")).data).toBe(true);
    expect((await a.rpc("is_moderator")).data).toBe(false);

    const privileges = await withSql(async (sql) => {
      const r = await sql.query<{ role: string; can: boolean }>(
        `select r as role, has_function_privilege(r, 'public.is_moderator()', 'EXECUTE') as can
           from unnest(array['anon', 'authenticated']) as r`,
      );
      return r.rows;
    });
    expect(privileges).toEqual([
      { role: "anon", can: false },
      { role: "authenticated", can: true },
    ]);
  });

  it("norm_text() trims the same whitespace set as src/lib/text.ts", async () => {
    const rows = await withSql(async (sql) => {
      const r = await sql.query<{ a: string | null; b: string | null; c: string | null }>(
        // E'' strings have no \v escape, so the vertical tab comes from chr(11).
        `select public.norm_text(E' \\t\\n\\r\\f' || chr(11) || 'abc' || chr(11) || E' \\t\\n') as a,
                public.norm_text(E'\\t\\t') as b,
                public.norm_text(E'  line 1\\nline 2 ') as c`,
      );
      return r.rows[0];
    });
    expect(rows).toEqual({ a: "abc", b: null, c: "line 1\nline 2" });
  });
});
