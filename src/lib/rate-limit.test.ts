import { describe, it, expect } from "vitest";
import { RATE_LIMIT_MESSAGE, rateLimitKey, rateLimitRule, rateLimitedResponse } from "./rate-limit";

describe("rateLimitRule", () => {
  it.each([
    ["POST", "/api/auth/signin", "AUTH_LIMITER"],
    ["POST", "/api/auth/signup/", "AUTH_LIMITER"],
    ["POST", "/api/transformations/guest", "GUEST_AI_LIMITER"],
    ["post", "/api/transformations/start", "AI_LIMITER"],
    ["POST", "/api/objects/abc/analyze", "AI_LIMITER"],
    ["POST", "/api/quality-scores/photo/p1", "AI_LIMITER"],
  ])("%s %s → %s", (method, path, limiter) => {
    expect(rateLimitRule(method, path)?.limiter).toBe(limiter);
  });

  it.each([
    ["GET", "/api/auth/signin"],
    ["POST", "/api/auth/signout"],
    ["POST", "/api/transformations/guestx"],
    ["POST", "/api/objects/abc/analyze/extra"],
    ["POST", "/api/styles"],
    ["GET", "/"],
  ])("%s %s is not limited", (method, path) => {
    expect(rateLimitRule(method, path)).toBeNull();
  });
});

describe("rateLimitKey", () => {
  it("keys signed-in AI calls by user, anonymous ones by IP, and separates scopes", () => {
    const ai = rateLimitRule("POST", "/api/transformations/start");
    const guest = rateLimitRule("POST", "/api/transformations/guest");
    if (!ai || !guest) throw new Error("rules missing");
    expect(rateLimitKey(ai, "1.2.3.4", "u1")).toBe("ai:user:u1");
    expect(rateLimitKey(ai, "1.2.3.4", null)).toBe("ai:ip:1.2.3.4");
    expect(rateLimitKey(guest, "1.2.3.4", "u1")).toBe("guest-ai:ip:1.2.3.4");
    // No client IP (local dev / E2E, never in production behind Cloudflare) → not limited.
    expect(rateLimitKey(guest, null, null)).toBeNull();
    expect(rateLimitKey(ai, null, null)).toBeNull();
    // Loopback = local Workers runtime, never a Cloudflare client IP.
    for (const ip of ["127.0.0.1", "::1", "::ffff:127.0.0.1"]) expect(rateLimitKey(guest, ip, null)).toBeNull();
    expect(rateLimitKey(ai, "127.0.0.1", "u1")).toBe("ai:user:u1");
  });
});

describe("rateLimitedResponse", () => {
  it("sends a form sign-in back to the form with a message (303)", () => {
    const req = new Request("http://localhost/api/auth/signin", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    const res = rateLimitedResponse(req);
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`/auth/signin?error=${encodeURIComponent(RATE_LIMIT_MESSAGE)}`);
  });

  it("answers JSON sign-up requests with 429", () => {
    const req = new Request("http://localhost/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    expect(rateLimitedResponse(req).status).toBe(429);
  });

  it("is a 429 JSON with Retry-After", async () => {
    const res = rateLimitedResponse();
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(await res.json()).toEqual({ error: "rate_limited" });
  });
});
