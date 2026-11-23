import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIContext, MiddlewareNext } from "astro";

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
