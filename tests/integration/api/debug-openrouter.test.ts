import { describe, it, expect } from "vitest";
import type { APIContext } from "astro";
import { GET } from "@/pages/api/debug/openrouter";

// security-notes.md: the diagnostics endpoint makes paid calls and describes the key,
// so only moderators may call it. Refusals happen before any provider request.

const ctx = (locals: Partial<App.Locals>) => ({ locals }) as unknown as APIContext;

describe("GET /api/debug/openrouter — access", () => {
  it("guest → 401", async () => {
    expect((await GET(ctx({ user: null }))).status).toBe(401);
  });

  it("signed-in seller → 403 forbidden", async () => {
    const res = await GET(
      ctx({ user: { id: "11111111-1111-1111-1111-111111111111" } as App.Locals["user"], role: "user" }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
  });
});
