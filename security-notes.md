# Security notes — Omnilister AI

Status as of **v1.1.0 (2026-11-24)**. Production: https://omnilister-ai.peter-be-cloud.workers.dev
(Cloudflare Workers + Supabase Postgres/Auth/Storage + OpenRouter).

This file says what we protect, how, which test proves it, and what is still open.
Keep it current: a PR that changes authentication, authorisation, secrets or a data
boundary updates this file in the same PR.

## 1. Assets and threats

| Asset                                     | Threat                                                                | Main control                                                                       |
| ----------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Seller's objects, photos, transformations | Another user (or a moderator) reads/changes them                      | Postgres RLS "owner" policies + Storage policies on `{user_id}/…` paths            |
| Moderation powers                         | A seller promotes themself or calls moderator APIs                    | `profiles.role` not writable by API roles; checks in middleware, handler and RPC   |
| Reporter identity                         | Author or moderator learns who reported a style                       | `style_reports` readable only by the reporter; queue RPC returns no user ids       |
| Shared style prompts                      | Malicious prompt (HTML/XSS, prompt injection) spread to other sellers | Text-only rendering; report → auto-hide at 3 → moderator decision                  |
| OpenRouter key / budget                   | Key leak, cost abuse through the AI endpoints                         | Key only in server secrets; guest model allowlist; diagnostics for moderators only |
| Supabase / Cloudflare credentials         | Leak through the repo or CI logs                                      | GitHub/Cloudflare secrets, gitleaks on every PR, masked values in workflows        |

## 2. Authentication and roles

- Supabase Auth (email + password); session in cookies set by `@supabase/ssr` with its
  defaults (`SameSite=Lax`, not HTTP-only — so XSS prevention below matters).
  Astro sessions are disabled (`session: false`).
- Two roles in `public.profiles.role`: `user` (default for every sign-up) and `moderator`.
  `INSERT/UPDATE/DELETE` on `profiles` is revoked from `anon` and `authenticated`, so a role
  can only be changed with database admin rights (SQL editor / migration).
- `src/middleware.ts` resolves the role from the DB on every request.
  Moderator routes (`/moderation`, `/api/moderation/*`): guest → 302 / 401, seller → 403,
  role lookup failure → 503 (fail closed, never "assume user").
- Every moderator API handler checks `isModerator()` again, and every moderator RPC checks
  `public.is_moderator()` in SQL — three independent layers.

## 3. Authorisation in the database

- RLS is enabled on every table in `public`. Owner policies (`user_id = auth.uid()`) for
  `objects`, `photos`, `quality_scores`, `transformations`; a moderator has **no** extra
  policy on any seller data.
- `styles`: everyone signed in reads public, non-hidden styles; authors also read their own.
  Column-level grants: API roles may write only `name, category, prompt, description,
is_public` (+ `user_id` on insert). `moderation_status`, `moderation_version` and
  `usage_count` are not writable from the API at all.
- `style_reports` and `moderation_actions`: no `INSERT/UPDATE/DELETE` for API roles.
  Writes happen only inside `SECURITY DEFINER` functions (`report_style`, `moderation_queue`,
  `moderate_style`), each with `SET search_path = ''`, an explicit role/visibility check,
  NULL-safe input validation, and `EXECUTE` revoked from `anon`.
- Moderator decisions use optimistic locking (`moderation_version` checked under
  `SELECT … FOR UPDATE`), so two moderators or a concurrent author edit cannot produce a
  decision about content the moderator never saw (409 `stale_version`).
- The audit log `moderation_actions` has no foreign keys on purpose: entries survive the
  deletion of the style or of the accounts involved.

## 4. Input, output and request safety

- API input is validated with zod (UUID path params, enums, lengths in code points with the
  same normalisation as SQL `norm_text`). Responses use fixed error codes; raw DB/provider
  messages are never returned (unknown errors → `500 internal_error`).
- XSS: all user content is rendered as React text; no `dangerouslySetInnerHTML`, and
  `set:html` in `.astro` files is blocked by ESLint. E2E tests render a style whose prompt is
  `<img src=x onerror=alert(1)>` and assert it appears as text, with no `img` element and no
  dialog.
- CSRF: Astro `security.checkOrigin` (on by default since Astro 5) rejects cross-site form
  posts; the JSON APIs need `Content-Type: application/json`, which a cross-site page cannot
  send without a CORS preflight that the app never answers.

## 5. AI-specific risks

- **Prompt injection through shared styles**: any seller can publish a style prompt that is
  later sent to the model for other sellers. Mitigation: reporting (reason
  `prompt_injection`), auto-hide after 3 independent reports, moderator queue and decisions
  (epic E-01). Hidden styles return 404 to everyone but the author.
- **Data sent to model providers**: photos and prompts go to OpenRouter and the chosen model
  provider (noted in `src/lib/config.ts`). Don't upload images with personal data.
- **Cost abuse**: `/api/transformations/guest` works without an account (guest editor). It
  accepts only the image models offered in the UI (`TRANSFORMATION_MODELS`, image output)
  and returns `400 unsupported_model` for anything else, before any provider call.
  `/api/debug/openrouter` (makes paid test calls) is restricted to moderators and no longer
  shows any part of the key.

## 5a. Rate limiting

Cloudflare Workers Rate Limiting binding (`wrangler.jsonc` → `ratelimits`), applied in
`src/middleware.ts` from one rule table (`src/lib/rate-limit.ts`). Over the limit → `429
{"error":"rate_limited"}` with `Retry-After: 60`. HTML form posts to sign-in / sign-up are sent back to
their form (303) with "Za dużo prób…" instead. The client IP is Cloudflare's
`CF-Connecting-IP`; without a real one (no header, or the loopback address used by the
local Workers runtime in dev / preview / E2E) IP rules are skipped.

| Route (POST)                                                                              | Limiter            | Key       | Limit    |
| ----------------------------------------------------------------------------------------- | ------------------ | --------- | -------- |
| `/api/auth/signin`, `/api/auth/signup`                                                    | `AUTH_LIMITER`     | client IP | 10 / min |
| `/api/transformations/guest`                                                              | `GUEST_AI_LIMITER` | client IP | 5 / min  |
| `/api/transformations/start`, `/api/objects/:id/analyze`, `/api/quality-scores/photo/:id` | `AI_LIMITER`       | user id   | 20 / min |

## 5b. Photo storage

Both buckets are private. `original-photos` was public from `20260601000001` until
`20261124000001`. Pages and APIs show originals at a stable app URL,
`/api/photos/[id]/original`, which checks the session and ownership (RLS + `user_id`) on
every request and streams the file with `Cache-Control: private, max-age=604800,
immutable` (stored files never change; each upload gets a new random name). Another
user's photo answers 404 with `no-store`. Server-side readers (the endpoint itself, AI
providers) use signed URLs valid for 5 minutes (`src/lib/photo-urls.ts`). Storage policies
allow reading and signing only under the owner's `{user_id}/…` prefix.

## 6. Secrets and configuration

| Secret                                           | Where it lives                            | Used by                                   |
| ------------------------------------------------ | ----------------------------------------- | ----------------------------------------- |
| `SUPABASE_URL`, `SUPABASE_KEY` (publishable key) | GitHub secrets, Cloudflare Worker secrets | build, app                                |
| `OPENROUTER_API_KEY`                             | Cloudflare Worker secret, GitHub secret   | app, weekly contract tests                |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`  | GitHub secrets                            | `deploy.yml`, `rollback.yml`              |
| `SUPABASE_DB_PASSWORD`                           | GitHub secret                             | `migrate.yml` (session pooler connection) |

- `.env`, `.env.production`, `.dev.vars`, `.env.test.*.local` are git-ignored. The committed
  `.env.test` holds only the public defaults of the local Supabase CLI stack (allowlisted in
  `.gitleaks.toml`).
- The migrate workflow percent-encodes the DB password, masks it (`::add-mask::`), prints
  only its shape (length, charset), and checks the login before running anything.
- Workflows run with `permissions: contents: read` unless they must comment on PRs.

**Rotation (incident or leak)**: OpenRouter → new key in the OpenRouter dashboard, then
update the Cloudflare Worker secret and the GitHub secret; Supabase DB password → reset in
Project Settings → Database, then the GitHub secret; Cloudflare token → roll it in the
Cloudflare dashboard, then the GitHub secret. Revoke the old value in each case.

## 7. Supply chain and CI

- Every PR: lint, typecheck, build, unit, integration against a local Supabase (RLS and
  privilege checks with real sessions), Playwright E2E, **gitleaks** secret scan,
  **dependency review** (blocks new vulnerable dependencies), AI code review comment.
- Dependabot for npm and GitHub Actions, grouped; `npm ci` with the committed lockfile.
- Production DB changes only through `Migrate production DB` (manual, dry run first,
  serialised by `concurrency`); deploys are serialised the same way.

## 8. Tests that prove the controls

| Control                                                                           | Test                                                                                                |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Seller cannot become moderator; column privileges                                 | `tests/integration/moderation/role.test.ts` (AC2)                                                   |
| Moderator sees no seller data                                                     | `role.test.ts` (AC5 — permission test)                                                              |
| Moderator routes: 302/401/403/503                                                 | `src/middleware.test.ts`, `role.test.ts`, `e2e/moderation-role.spec.ts`                             |
| Report rules, reporter anonymity, no direct writes                                | `tests/integration/moderation/report.test.ts`                                                       |
| Queue access and no user ids in the payload                                       | `tests/integration/moderation/queue.test.ts`                                                        |
| Decisions: only moderators, 404 for private styles, races, stale versions         | `tests/integration/moderation/decision.test.ts`                                                     |
| SQL ⇔ TS transition table                                                         | `tests/integration/moderation/parity.test.ts`                                                       |
| Cross-account object/photo access (IDOR)                                          | `tests/integration/api/photos-ownership.test.ts`                                                    |
| Rate-limit rules, 429, fail-open behaviour                                        | `src/lib/rate-limit.test.ts`, `src/middleware.test.ts`                                              |
| Private photos: owner endpoint + cache policy, public URL and other users refused | `tests/integration/api/private-photos.test.ts`, `src/lib/photo-urls.test.ts`                        |
| Guest model allowlist, debug endpoint access                                      | `tests/integration/transformations/guest.test.ts`, `tests/integration/api/debug-openrouter.test.ts` |
| XSS rendering                                                                     | `e2e/moderation-queue.spec.ts`, `e2e/moderation.spec.ts`                                            |

## 9. Known gaps (accepted, tracked)

Fixed in v1.1.0: rate limiting (§5a) and the public original-photos bucket (§5b).

1. **No security headers / CSP** beyond the platform defaults.
2. **Rate limits fail open**: if the limiter binding is missing or errors, requests pass
   (logged). Limits are per Cloudflare location and approximate.
3. **AI code review is advisory**: it flags many false positives (each answered on the PR),
   so the human review stays the merge gate.
4. **Supabase free tier pauses** the project after inactivity; the app then answers 5xx
   until it is resumed in the dashboard.
5. Unused secret `SUPABASE_ACCESS_TOKEN` (old migrate workflow) should be deleted from the
   repository secrets and the token revoked in Supabase.

Reporting a vulnerability: open a private security advisory on the GitHub repository
(Security → Advisories), not a public issue.
