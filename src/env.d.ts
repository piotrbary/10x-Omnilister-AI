declare namespace App {
  interface Locals {
    user: import("@supabase/supabase-js").User | null;
    /** `null` for guests (or when the role could not be loaded — see roleError). */
    role: import("@/lib/auth/roles").Role | null;
    /** True when reading profiles.role failed; moderator routes then fail closed (503). */
    roleError?: boolean;
    runtime: {
      ctx: {
        waitUntil(promise: Promise<unknown>): void;
        passThroughOnException(): void;
      };
    };
  }
}

// Worker bindings (wrangler.jsonc). Only what the app reads; full types would need
// @cloudflare/workers-types. Vitest aliases this module to tests/stubs/cloudflare-workers.ts.
declare module "cloudflare:workers" {
  export const env: Record<string, unknown>;
}
