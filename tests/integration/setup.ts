import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_KEY } from "astro:env/server";
import type { Database } from "@/types/database.generated";

// Phase 3 — real-Supabase test fixtures. Credentials mirror supabase/seed.sql.
// Two seeded, owner-distinct users let cross-account RLS/IDOR tests (Phases 4–5)
// assert real ownership separation.
//
// Wired as a vitest `setupFiles` entry (vitest.config.ts) per the Phase 3 contract,
// and also imported directly by DB tests for its helpers. Safe as a setupFile: it
// has no top-level side effects — the Supabase env guard lives inside the helpers
// (signInAs / cookieHeaderFor), which only DB tests call, so unit/guest tests are
// unaffected even though the module loads for every test file.

export const TEST_USERS = {
  A: { id: "11111111-1111-1111-1111-111111111111", email: "usera@test.local", password: "testpass123" },
  B: { id: "22222222-2222-2222-2222-222222222222", email: "userb@test.local", password: "testpass123" },
  C: { id: "33333333-3333-3333-3333-333333333333", email: "userc@test.local", password: "testpass123" },
  D: { id: "44444444-4444-4444-4444-444444444444", email: "userd@test.local", password: "testpass123" },
  // Seeded with profiles.role = 'moderator' (supabase/seed.sql).
  M: { id: "55555555-5555-5555-5555-555555555555", email: "moderator@test.local", password: "testpass123" },
} as const;

export type TestUser = keyof typeof TEST_USERS;

// Returns a Supabase client carrying user A's or B's authenticated session.
export async function signInAs(which: TestUser): Promise<SupabaseClient<Database>> {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("SUPABASE_URL/SUPABASE_KEY missing — is .env.test wired and Supabase running?");
  }
  const client = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { email, password } = TEST_USERS[which];
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(`sign-in as user ${which} (${email}) failed: ${error.message}`);
  }
  return client;
}

// Timestamp + random suffix so per-test rows don't collide across re-runs / parallel workers.
export const uniqueId = (prefix = "t"): string => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Builds a real auth Cookie header for a seeded user via the actual @supabase/ssr
// encoder, so route/middleware handlers reconstruct the session from the request
// Cookie header and run their queries under that user's JWT (RLS active). No mocks.
export async function cookieHeaderFor(which: TestUser): Promise<string> {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("SUPABASE_URL/SUPABASE_KEY missing — is .env.test wired and Supabase running?");
  }
  const jar = new Map<string, string>();
  const writer = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        cookies.forEach(({ name, value }) => {
          if (value) jar.set(name, value);
          else jar.delete(name);
        });
      },
    },
  });
  const { email, password } = TEST_USERS[which];
  const { error } = await writer.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`writer sign-in as ${which} failed: ${error.message}`);
  if (jar.size === 0) throw new Error("no auth cookies captured from ssr writer");
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

// Direct SQL as the local `postgres` superuser — for assertions PostgREST can't make
// (effective privileges, auth.users cleanup). Local Supabase CLI default; CI sets DB_URL
// from `supabase status`. Never point this at a remote database.
const LOCAL_DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export async function withSql<T>(fn: (client: import("pg").Client) => Promise<T>): Promise<T> {
  const { Client } = await import("pg");
  const client = new Client({ connectionString: process.env.DB_URL ?? LOCAL_DB_URL });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}
