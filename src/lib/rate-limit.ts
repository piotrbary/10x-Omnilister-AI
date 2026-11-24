// Rate limiting for the endpoints that cost money or invite brute force
// (security-notes.md §9 gap 1). Uses Cloudflare's Workers Rate Limiting binding
// (wrangler.jsonc "ratelimits"); limits are per Cloudflare location and approximate,
// which is enough to stop scripted abuse.

/** Binding names — must match "ratelimits" in wrangler.jsonc. */
export type LimiterName = "AUTH_LIMITER" | "GUEST_AI_LIMITER" | "AI_LIMITER";

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface RateLimitRule {
  limiter: LimiterName;
  /** ip: anonymous endpoints; user: signed-in endpoints (falls back to ip). */
  keyBy: "ip" | "user";
  /** Short label used in the key so rules never share a bucket. */
  scope: string;
}

const segment = "[^/]+";
const RULES: { method: string; pattern: RegExp; rule: RateLimitRule }[] = [
  // Brute force / account spam. Supabase Auth has its own limits; this caps our API.
  {
    method: "POST",
    pattern: /^\/api\/auth\/(signin|signup)$/,
    rule: { limiter: "AUTH_LIMITER", keyBy: "ip", scope: "auth" },
  },
  // Paid AI call without an account.
  {
    method: "POST",
    pattern: /^\/api\/transformations\/guest$/,
    rule: { limiter: "GUEST_AI_LIMITER", keyBy: "ip", scope: "guest-ai" },
  },
  // Paid AI calls for signed-in sellers.
  {
    method: "POST",
    pattern: new RegExp(`^/api/objects/${segment}/analyze$`),
    rule: { limiter: "AI_LIMITER", keyBy: "user", scope: "ai" },
  },
  {
    method: "POST",
    pattern: /^\/api\/transformations\/start$/,
    rule: { limiter: "AI_LIMITER", keyBy: "user", scope: "ai" },
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/quality-scores/photo/${segment}$`),
    rule: { limiter: "AI_LIMITER", keyBy: "user", scope: "ai" },
  },
];

/** The rule for a request, or null when the route is not rate limited. */
export function rateLimitRule(method: string, path: string): RateLimitRule | null {
  const normalised = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return RULES.find((r) => r.method === method.toUpperCase() && r.pattern.test(normalised))?.rule ?? null;
}

/**
 * Key for the limiter: scope + caller identity, or null when there is nobody to key on.
 * The client IP comes from `CF-Connecting-IP`, which Cloudflare always sets (and
 * overwrites) in production. Without it — local dev, preview, E2E — IP rules are skipped
 * instead of putting every caller into one shared "unknown" bucket.
 */
export function rateLimitKey(rule: RateLimitRule, ip: string | null, userId: string | null): string | null {
  if (rule.keyBy === "user" && userId) return `${rule.scope}:user:${userId}`;
  return ip ? `${rule.scope}:ip:${ip}` : null;
}

export const RETRY_AFTER_SECONDS = 60;

export function rateLimitedResponse(): Response {
  return new Response(JSON.stringify({ error: "rate_limited" }), {
    status: 429,
    headers: { "Content-Type": "application/json", "Retry-After": String(RETRY_AFTER_SECONDS) },
  });
}

/** Reads a limiter binding from the Worker env; undefined when it is not configured. */
export async function getLimiter(name: LimiterName): Promise<RateLimiter | undefined> {
  const { env } = await import("cloudflare:workers");
  const candidate = env[name];
  return candidate && typeof (candidate as RateLimiter).limit === "function" ? (candidate as RateLimiter) : undefined;
}
