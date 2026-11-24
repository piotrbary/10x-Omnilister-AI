import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";
import type { Database } from "../src/types/database.generated";

// Seeded users — mirror supabase/seed.sql and tests/integration/setup.ts.
// Local-only credentials (local Supabase CLI stack), never used against production.
export const USERS = {
  A: { email: "usera@test.local", password: "testpass123" },
  B: { email: "userb@test.local", password: "testpass123" },
  C: { email: "userc@test.local", password: "testpass123" },
  D: { email: "userd@test.local", password: "testpass123" },
  M: { email: "moderator@test.local", password: "testpass123" }, // profiles.role = 'moderator'
} as const;
export type SeedUser = keyof typeof USERS;

// Local Supabase CLI defaults (same public dev values as the committed .env.test).
const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const SUPABASE_KEY = process.env.SUPABASE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

export const uniqueName = (prefix: string): string =>
  `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** Supabase client signed in as a seeded user — for test setup / cleanup only (RLS applies). */
export async function dbAs(user: SeedUser): Promise<SupabaseClient<Database>> {
  const client = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword(USERS[user]);
  if (error) throw new Error(`setup sign-in as ${user} failed: ${error.message}`);
  return client;
}

/** Signs in through the real UI form, the way a seller does. */
export async function signInViaUi(page: Page, user: SeedUser): Promise<void> {
  await page.goto("/auth/signin");
  await page.getByLabel("Email").fill(USERS[user].email);
  await page.getByLabel("Password", { exact: true }).fill(USERS[user].password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/"));
}
