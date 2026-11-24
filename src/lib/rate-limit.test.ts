import { describe, it, expect } from "vitest";
import { rateLimitKey, rateLimitRule, rateLimitedResponse } from "./rate-limit";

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
  });
});

describe("rateLimitedResponse", () => {
  it("is a 429 JSON with Retry-After", async () => {
    const res = rateLimitedResponse();
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(await res.json()).toEqual({ error: "rate_limited" });
  });
});
