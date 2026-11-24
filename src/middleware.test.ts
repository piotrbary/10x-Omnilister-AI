import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIContext, MiddlewareNext } from "astro";
import { env } from "cloudflare:workers";

// US-01 AC3c (review r2 N1): authentication succeeds, then reading profiles.role
// fails → moderator routes must fail closed (503), other routes keep working.
const fakeClient = {
  auth: { getUser: vi.fn() },
  from: vi.fn(),
};
vi.mock("@/lib/supabase", () => ({ createClient: () => fakeClient }));

const { onRequest } = await import("@/middleware");

function ctx(path: string): APIContext {
  return {
    request: new Request(`http://localhost${path}`),
    url: new URL(`http://localhost${path}`),
    cookies: {},
    locals: {},
    redirect: (to: string) => new Response(null, { status: 302, headers: { Location: to } }),
  } as unknown as APIContext;
}

const next: MiddlewareNext = () => Promise.resolve(new Response("next", { status: 200 }));

function profileQueryReturning(result: { data: unknown; error: unknown }) {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: () => Promise.resolve(result) };
  fakeClient.from.mockReturnValue(chain);
}

describe("middleware — role read failure", () => {
  beforeEach(() => {
    fakeClient.auth.getUser.mockResolvedValue({ data: { user: { id: "u1", email: "u1@test.local" } } });
    profileQueryReturning({ data: null, error: { message: "connection reset" } });
  });

  it("answers 503 on the moderation page", async () => {
    const res = (await onRequest(ctx("/moderation"), next)) as Response;
    expect(res.status).toBe(503);
  });

  it("answers 503 JSON on the moderation API", async () => {
    const res = (await onRequest(ctx("/api/moderation/queue"), next)) as Response;
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "role_unavailable" });
  });

  it("does not block non-moderator routes", async () => {
    const res = (await onRequest(ctx("/objects"), next)) as Response;
    expect(res.status).toBe(200);
  });
});

describe("middleware — role resolution", () => {
  it("exposes the role on locals and lets a moderator through", async () => {
    fakeClient.auth.getUser.mockResolvedValue({ data: { user: { id: "m1" } } });
    profileQueryReturning({ data: { role: "moderator" }, error: null });
    const c = ctx("/moderation");
    const res = (await onRequest(c, next)) as Response;
    expect(res.status).toBe(200);
    expect(c.locals.role).toBe("moderator");
  });

  it("treats a missing profile row as 'user' (403 on moderation)", async () => {
    fakeClient.auth.getUser.mockResolvedValue({ data: { user: { id: "u2" } } });
    profileQueryReturning({ data: null, error: null });
    const c = ctx("/moderation");
    const res = (await onRequest(c, next)) as Response;
    expect(res.status).toBe(403);
    expect(c.locals.role).toBe("user");
  });
});

describe("middleware — rate limiting (security-notes.md)", () => {
  const keys: string[] = [];
  let allow = true;

  beforeEach(() => {
    keys.length = 0;
    allow = true;
    env.GUEST_AI_LIMITER = {
      limit: ({ key }: { key: string }) => {
        keys.push(key);
        return Promise.resolve({ success: allow });
      },
    };
    fakeClient.auth.getUser.mockResolvedValue({ data: { user: null } });
  });

  const post = (path: string, ip = "203.0.113.7"): APIContext => {
    const c = ctx(path);
    (c as { request: Request }).request = new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { "CF-Connecting-IP": ip },
    });
    return c;
  };

  it("lets the request through while the limiter allows it, keyed by IP", async () => {
    const res = (await onRequest(post("/api/transformations/guest"), next)) as Response;
    expect(res.status).toBe(200);
    expect(keys).toEqual(["guest-ai:ip:203.0.113.7"]);
  });

  it("answers 429 rate_limited when the limiter refuses", async () => {
    allow = false;
    const res = (await onRequest(post("/api/transformations/guest"), next)) as Response;
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited" });
  });

  it("fails open when the binding is missing or throws", async () => {
    delete env.GUEST_AI_LIMITER;
    expect(((await onRequest(post("/api/transformations/guest"), next)) as Response).status).toBe(200);
    env.GUEST_AI_LIMITER = { limit: () => Promise.reject(new Error("boom")) };
    expect(((await onRequest(post("/api/transformations/guest"), next)) as Response).status).toBe(200);
  });

  it("skips IP rules when Cloudflare did not supply a client IP", async () => {
    allow = false;
    const c = ctx("/api/transformations/guest");
    (c as { request: Request }).request = new Request("http://localhost/api/transformations/guest", {
      method: "POST",
    });
    expect(((await onRequest(c, next)) as Response).status).toBe(200);
    expect(keys).toEqual([]);
  });

  it("does not touch routes without a rule", async () => {
    allow = false;
    expect(((await onRequest(post("/api/styles"), next)) as Response).status).toBe(200);
    expect(keys).toEqual([]);
  });
});
