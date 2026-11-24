# Changelog

All notable changes to Omnilister AI. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.3.0] — 2026-11-24

Omnilister Design System v1.0: the app's own design language, documented, enforced and
applied to every screen.

### Design system

- **Omnilister Design System (ODS) v1.0** replaces the copied Notion reference: `Design.md`
  rewritten (principles, colour/typography/spacing/radius/elevation/motion/z-index tokens,
  components with variants, states and accessibility rules, patterns, content guidelines,
  governance). Own palette (Omni Indigo, Studio Amber, Night Ink, warm paper neutrals).
- Tokens: semantic layer, status pairs, focus ring, motion (honours reduced motion), layers;
  Tailwind `*-ds-*` utilities.
- Components in `src/components/ui`: Button, Card, Badge, Alert, Label/Input/Textarea/Select/
  FieldHint/FieldError, Dialog, Tabs, Spinner, EmptyState, PageHeader.
- Every screen moved to the tokens; the dark "cosmic" screens (style library, moderation,
  object details, transformation, auth helpers) now use the same light system.
- Living style guide at `/design-system` (+ E2E test); WCAG 2.2 AA contrast test computed
  from the token values; `npm run lint:design` guard in CI.
- Shared Dialog: Escape closes the report and moderation dialogs, and the first field gets
  focus. Editor photo thumbnails load lazily.

## [1.2.0] — 2026-11-24

Prompt-injection hardening for AI photo transformations, project skill for database work,
and documented agent permissions (course requirements 6 and 10).

### Security

- Prompt-injection hardening for image transformations (after the successful probe in
  `security-notes.md` §11.2): integrity rules sent as the system message with style text
  delimited as data; override phrases (EN/PL) rejected with `400 prompt_rejected` for styles
  and transformation requests; a vision-model before/after check rejects results that change
  the product (`422 product_altered`, failed job without retries). Polish error messages in
  the editor and style form.
- A text-only reply from the image model (usually a refusal to change the product) is now
  `422 model_refused` instead of a generic 500; jobs fail without retries.
- Re-test in production recorded in `security-notes.md` §11.3: the original attack is
  rejected up front; a paraphrase is caught by the before/after check (`422 product_altered`).

### Fixed

- A failed transformation no longer shows its internal processing log (provider responses
  included) in the editor or job card; known codes get a Polish message, anything else a
  generic one.

### Added

- Project skill `omnilister-db-change` (`.claude/skills/`) with this repo's database rules and
  rollout workflow; `AGENTS.md` lists skills and hooks.
- `security-notes.md` §10 (permissions of every AI agent used to build and run the project)
  and §11 (two real prompt-injection attempts: the CI reviewer resisted; the image model
  followed an injected instruction over the guardrail — fixed by the hardening above).

## [1.1.1] — 2026-11-24

### Fixed

- Photos loaded about 10× slower after 1.1.0: every page load produced new signed URLs,
  so the browser downloaded every original again. Originals are now served at a stable
  URL (`/api/photos/[id]/original`) with an ownership check and a private 7-day browser
  cache; pages no longer sign URLs while rendering.

## [1.1.0] — 2026-11-24

Closes the two known gaps listed for v1.0.0 (`security-notes.md` §9). Migration
`20261124000001_private_original_photos.sql`; see `docs/rollback.md` before rolling the
Worker back past this release.

### Security

- Rate limiting with the Workers Rate Limiting binding: sign-in/sign-up 10/min and guest AI
  transform 5/min per IP, signed-in AI calls 20/min per user; `429 rate_limited` with
  `Retry-After`.
- The `original-photos` bucket is private again; pages and APIs return signed URLs (1 h for
  display, 5 min for AI providers). New uploads store the storage path.
- A rate-limited HTML form sign-in / sign-up goes back to its form with a message (303)
  instead of a raw JSON page. IP limits are skipped when there is no real client IP
  (local Workers runtime), so local runs and E2E are not throttled.

### Fixed

- Photo quality scoring signed the full stored URL as if it were a storage path; it now
  signs the real path in one batch request.

## [1.0.0] — 2026-11-24

First release. Production: https://omnilister-ai.peter-be-cloud.workers.dev

### Added

- **Objects and photos**: sellers create objects (car, real estate, item), upload photos
  (JPEG/PNG/WebP, max 10 MB) and manage them; every record is visible only to its owner.
- **AI quality score**: photo scoring with a vision model and category-specific criteria,
  "before / after" comparison in the editor.
- **AI transformations**: style-based photo transformation through OpenRouter (Gemini and
  GPT image models, model selector), save or discard the result; guest editor without an
  account.
- **Style library**: system presets plus user styles; publish a style for everyone or keep
  it private; "Save as style" from a transformation.
- **Epic E-01 — style library moderation** (#13):
  - US-01 Moderator role (#14): `profiles.role` (`user` / `moderator`), role resolved in the
    middleware, `/moderation` and `/api/moderation/*` restricted, "Moderacja" link for
    moderators only.
  - US-02 Report a style (#15): reasons with comments, one open report per user, the style
    goes "under review" and is hidden automatically after 3 reports; badges in the library.
  - US-03 Moderation queue (#16): "Do przeglądu" / "Ukryte" tabs ordered by number and age of
    reports, paging by 100, reporter identities never exposed.
  - US-04 Moderator decisions (#17): hide / restore with a note, optimistic locking
    (409 on stale data), restore resolves the reports, audit log that outlives the style
    and the accounts.
- **Quality gates on every PR**: lint, typecheck, build, unit tests, integration tests on a
  local Supabase (RLS, privileges, permission tests), Playwright E2E, gitleaks secret scan,
  dependency review, AI code review comment.
- **Operations**: auto-deploy to Cloudflare Workers on merge, serialised deploys;
  manual _Migrate production DB_ workflow (dry run first, login check); _Rollback
  production_ workflow and runbook (`docs/rollback.md`); weekly paid contract tests.
- **Docs**: PRD, roadmap, epic with stories, acceptance criteria and specs reviewed by a
  second model (Codex), `AGENTS.md`, `security-notes.md`.

### Changed

- Upgraded to Astro 7 (Vite 8) and Node 24 for security fixes; Astro sessions disabled.
- AI provider: DALL-E 3 replaced by Gemini through OpenRouter.
- Paid OpenRouter tests moved out of the PR gate into `tests/contract` (weekly run).
- Dependencies updated through grouped Dependabot PRs (Stryker 10, wrangler-action 4,
  checkout/setup-node 7, gitleaks 3, dependency-review 5).

### Removed

- `styles.is_reported` and `styles.reporter_user_id` (replaced by `style_reports`).

### Security

- Seller cannot change their own role (privileges revoked on `profiles`); moderators get no
  access to sellers' objects, photos or transformations.
- Moderation data is written only through `SECURITY DEFINER` functions with explicit role
  checks and `search_path = ''`; moderation columns are not writable from the API.
- Guest transform endpoint accepts only the image models offered in the UI and no longer
  returns provider error messages; the OpenRouter diagnostics endpoint is moderator-only and
  never shows any part of the key.
- Storage path validation against IDOR on photo upload.
- Known gaps for the next releases are listed in `security-notes.md` §9.

[Unreleased]: https://github.com/piotrbary/10x-Omnilister-AI/compare/v1.3.0...HEAD
[1.3.0]: https://github.com/piotrbary/10x-Omnilister-AI/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/piotrbary/10x-Omnilister-AI/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/piotrbary/10x-Omnilister-AI/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/piotrbary/10x-Omnilister-AI/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/piotrbary/10x-Omnilister-AI/releases/tag/v1.0.0
