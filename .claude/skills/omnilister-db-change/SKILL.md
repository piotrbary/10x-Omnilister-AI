---
name: omnilister-db-change
description: Make a database change in Omnilister AI end to end — new Supabase migration, RLS / column grants / SECURITY DEFINER RPC pattern, regenerated types, permission tests, then the production rollout through the "Migrate production DB" workflow. Use when a task adds or changes a table, column, policy, storage bucket or Postgres function, or says "migration", "RLS", "RPC", "zmiana w bazie", "migracja".
allowed-tools:
  - Read
  - Write
  - Edit
  - Bash
  - Grep
  - Glob
---

# omnilister-db-change — database changes the way this repo does them

Every rule below comes from something that went wrong or was decided in this project
(epic E-01, v1.0–v1.1.1). Follow the steps in order; stop and ask only where a step says so.

## 0. Before writing SQL

- Read `security-notes.md` §3 (authorisation model) and the latest migration in
  `supabase/migrations/` to match naming and style.
- Decide who may read and write the new data **per role** (`anon`, `authenticated`
  seller, `moderator`). Write that down in the PR description first.

## 1. Write a new migration (never edit an applied one)

- File: `supabase/migrations/<YYYYMMDDhhmmss>_<snake_name>.sql`; the timestamp must sort
  after the last file. Header comment: story/issue id + spec path.
- Tables: `ENABLE ROW LEVEL SECURITY` in the same migration. Owner data uses
  `user_id = auth.uid()` policies. **Moderators get no policy on seller data.**
- Columns that only the system may change (statuses, versions, counters): revoke table
  privileges and grant **column** privileges explicitly, for INSERT and UPDATE:
  `REVOKE INSERT, UPDATE ON t FROM anon, authenticated; GRANT UPDATE (a, b) ON t TO authenticated;`
- Writes with rules (state transitions, audit rows, cross-table checks) go through a
  `SECURITY DEFINER` function, exactly like `report_style` / `moderate_style`:
  - `LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''`, fully qualified names;
  - role check first (`public.is_moderator()` or `auth.uid() IS NULL`);
  - NULL-safe input checks (`p IS NULL OR p NOT IN (...)` — `NULL NOT IN` is NULL);
  - visibility inside the `SELECT … FOR UPDATE` query, so a forbidden row looks missing;
  - optimistic version check under the lock when a human decides on what they saw;
  - fixed error codes via `RAISE EXCEPTION '<code>'` (the API maps them; never leak raw messages);
  - `REVOKE ALL ON FUNCTION … FROM PUBLIC, anon; GRANT EXECUTE … TO authenticated;`
- Make it **backward compatible** with the running Worker when you can (add first, drop
  in a later release). If you must drop/rename something the deployed code reads, say so
  in the PR and in `docs/rollback.md` ("don't roll back past …").

## 2. Apply locally and regenerate types

```bash
npx supabase migration up --local
npm run db:types        # rewrites src/types/database.generated.ts
```

## 3. Tests that prove the permissions (required)

Add integration tests under `tests/integration/…` (real local Supabase, real sessions via
`signInAs` / `cookieHeaderFor`, no mocks). Minimum set:

- happy path for the allowed role;
- **another seller (A vs B) cannot read or change it** — through REST _and_ the API;
- the wrong role gets 403 / `forbidden` from the API and from the RPC directly;
- `anon` cannot execute new functions: `has_function_privilege('anon', 'public.fn(args)', 'EXECUTE') = false`;
- protected columns are not writable: `has_column_privilege(...)`;
- every refused request leaves a DB snapshot unchanged.

Then a quick **mutation check**: temporarily remove the role check / version check from
the function body (apply with a throwaway `pg` script), confirm tests fail, restore.

## 4. Local gate

```bash
npm run lint && npm run typecheck && npm run build && npx vitest run
```

E2E runs in CI (`e2e.yml`). Note: on the Windows dev machine the local Workers runtime
may not reach local Supabase, so trust CI for Playwright.

## 5. Production rollout (only through the workflow)

Never run `supabase db push` against production from a laptop. Use GitHub Actions →
**Migrate production DB** (`.github/workflows/migrate.yml`) from the PR branch:

1. `dry_run = true` → the log must list **exactly** your new migration(s). The "Login
   check" step must pass first; if it fails, stop and ask the owner to reset
   `SUPABASE_DB_PASSWORD` (you never handle the password).
2. Ask the owner for approval, then `dry_run = false`.
3. Merge right after (the deploy follows); if the old code breaks on the new schema,
   say how long the gap is.
4. Check production (status codes, a quick read through the API).

## 6. Paperwork in the same PR

- `security-notes.md` if the access model changed (and the test table in §8).
- `CHANGELOG.md` under `[Unreleased]`.
- `docs/rollback.md` if rolling the Worker back past this release would break.
