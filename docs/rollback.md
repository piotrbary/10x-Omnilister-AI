# Rollback runbook

Production: https://omnilister-ai.peter-be-cloud.workers.dev (Cloudflare Worker `omnilister-ai`)
and Supabase project `kpplmltwctkfwrdtllez`.

Every merge to `main` deploys a new Worker version (`deploy.yml`). Code and database roll
back separately: **a Worker rollback never touches the database.**

## 1. Decide what broke

| Symptom after a release                                                   | Roll back                                                          |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| UI / API error, the DB schema is unchanged in that release                | Worker only (§2)                                                   |
| Release had a migration, and the old code still works with the new schema | Worker only (§2); keep the migration                               |
| The migration itself is wrong (data, constraint, function)                | Forward fix migration (§3), then deploy                            |
| Supabase is paused or down (5xx everywhere, `/` included)                 | Nothing to roll back: resume the project in the Supabase dashboard |

Our migrations are written so the previous app version keeps working after them
(additive functions and columns). The exception is
`20261123000002_style_moderation.sql` (US-02): it dropped `styles.is_reported` and
`reporter_user_id`, so app versions from before v1.0 cannot run on today's schema.
Don't roll the Worker back past PR #44.

`20261124000001_private_original_photos.sql` made the photo bucket private. A Worker
older than that release still builds public photo URLs, so after rolling the Worker back
past it, images stay broken until a forward migration sets `public = true` again (which
re-opens the gap described in `security-notes.md`).

## 2. Worker rollback (minutes, no rebuild)

**GitHub Actions (preferred, audited):** Actions → _Rollback production_ → Run workflow:

1. `mode = list`: the log shows the recent deployments with their version ids and
   creation times. Match the time with the _Deploy_ run of the last good merge in the
   Actions tab.
2. `mode = rollback`, `version_id` = the last good version (leave it empty for "the one
   before the latest"), `reason` = for example `revert PR 48`.
3. The workflow switches 100 % of traffic, then checks that `GET /` returns 200.

**Cloudflare dashboard (if GitHub is unavailable):** Workers & Pages → `omnilister-ai` →
Deployments → pick the version → _Rollback_.

**CLI (fallback):** `npx wrangler deployments list` then `npx wrangler rollback <version-id> --message "<reason>"`.

The rollback is not permanent: the next merge to `main` deploys again. So in parallel,
**revert the bad PR** (`gh pr view <n>` → _Revert_ button, or `git revert -m 1 <merge-sha>`),
let CI pass, and merge the revert. That way `main` matches what runs in production.

## 3. Database: forward fixes only

Supabase migrations are applied in order and never edited after they run.

1. Write a new migration that undoes or corrects the change (for example
   `DROP FUNCTION public.moderate_style(uuid, text, integer, text);`, or restore a column).
2. Open a PR. CI applies all migrations to a fresh local Supabase and runs the
   integration and E2E tests on the result.
3. Run _Migrate production DB_ from that branch: first `dry_run = true` (it lists exactly
   the migrations it will apply), then `dry_run = false`.
4. Merge, so the matching code deploys.

Before a risky migration, take a dump:
`npx supabase db dump --db-url "<session pooler URL>" -f backup.sql` (password from
Project Settings → Database; never commit the file).

## 4. After a rollback

- Add a line to `CHANGELOG.md` under the next version ("Reverted …").
- If a secret was involved, rotate it (`security-notes.md` §6).
- Write a short note on the PR or issue: what broke, what was rolled back, follow-up.
