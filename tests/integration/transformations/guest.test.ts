import { describe, it, expect } from "vitest";
import type { APIContext } from "astro";
import { POST } from "@/pages/api/transformations/guest";

// Risk #5 — guest transform endpoint input validation (no model call, no cost).
// The paid "reachable without a session" case lives in
// tests/contract/guest-transform.contract.test.ts (runs on schedule, not on every PR).

function makeContext(body: unknown): APIContext {
  const request = new Request("http://localhost/api/transformations/guest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  // The handler only reads context.request.json(); the rest of APIContext is irrelevant here.
  return { request } as unknown as APIContext;
}

describe("guest transform endpoint — Risk #5 cost boundary", () => {
  it("returns 400 when a required field is missing (no model call)", async () => {
    const res = await POST(
      makeContext({ mimeType: "image/png", style_name: "studio" }), // imageBase64 missing
    );

    expect(res.status).toBe(400);
    const data = (await res.json()) as { error?: string };
    expect(data.error).toMatch(/imageBase64/);
  });
});
