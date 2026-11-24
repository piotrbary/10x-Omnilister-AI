# Repository Guidelines

Omnilister AI is a web application built on the 10x Astro Starter: Astro 7 (SSR, Vite 8) + React 19 (islands) + TypeScript 5 strict + Tailwind CSS 4 + Supabase (auth/storage) + Cloudflare Workers edge runtime.

## Hard Rules

- **Never expose Supabase credentials client-side.** `SUPABASE_URL` and `SUPABASE_KEY` are declared `context: "server", access: "secret"` in `@astro.config.mjs`. Any client-side import is a security bug.
- **Never use `set:html` without sanitization.** ESLint rule `astro/no-set-html-directive` is set to `error`.
- **Cloudflare edge constraints.** Do not call Node.js APIs not covered by the `nodejs_compat` compatibility flag — they fail silently at runtime.
- **Centralise route protection in `src/middleware.ts`.** Add protected paths to `PROTECTED_ROUTES`; per-page redirects are a bug.
- **UI uses the Omnilister Design System only** (`Design.md`): tokens from `src/styles/design-tokens.css` via `*-ds-*` Tailwind utilities, components from `src/components/ui/`. No default Tailwind palette colours, `text-white`/`bg-black` or hex/rgb colours: `npm run lint:design` fails CI. A new visual value goes into the tokens and `Design.md` first; check it in `/design-system`.

## Skills & Hooks

- **Project skill `omnilister-db-change`** (`.claude/skills/omnilister-db-change/SKILL.md`): use it for any migration, RLS policy, column grant, storage bucket or Postgres function. It covers the `SECURITY DEFINER` pattern, permission tests and the workflow-only production rollout.
- Generic 10x skills (`10x-plan`, `10x-implement`, `10x-e2e`, …) live next to it in `.claude/skills/`.
- **Hook** (`.claude/settings.json`): after every `Write`/`Edit`, `vitest related <file> --run` runs, so fix failing related tests before moving on. **Husky pre-commit** runs `lint-staged`; never bypass it with `--no-verify`.
- Agent permissions and the prompt-injection results are documented in `security-notes.md` §10–§11.

## Project Structure

- `src/pages/` — file-based Astro routes
- `src/pages/api/` — server endpoints
- `src/components/` — `.astro` and `.tsx` components
- `src/layouts/` — Astro layouts
- `src/lib/` — Supabase client and shared utilities
- `src/middleware.ts` — auth guard; add protected paths to `PROTECTED_ROUTES` here
- `supabase/` — local Supabase CLI config
- `wrangler.jsonc` — Cloudflare Workers runtime config

`@/*` maps to `src/*` (see `@tsconfig.json`).

## Build, Test, and Development Commands

| Command                 | Purpose                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | Dev server (Cloudflare workerd runtime)                                                                 |
| `npm run build`         | Production build — requires `SUPABASE_URL` + `SUPABASE_KEY`                                             |
| `npm run lint`          | ESLint with strict type-checked rules                                                                   |
| `npm run lint:fix`      | Auto-fix ESLint issues                                                                                  |
| `npm run format`        | Prettier across all file types                                                                          |
| `npm run preview`       | Preview production build locally (workerd; reads `.dev.vars`)                                           |
| `npm run test:unit`     | Unit tests only (`src/**/*.test.ts`), no services                                                       |
| `npm test`              | Unit + integration (`tests/integration/**`) — needs `npx supabase start`                                |
| `npm run test:e2e`      | Playwright E2E (`e2e/**`) on the built app — needs Supabase, `npm run build`, `.dev.vars`               |
| `npm run test:contract` | Paid OpenRouter contract tests (`tests/contract/**`) — needs `OPENROUTER_API_KEY`; never in the PR gate |

CI runs on every PR to `main` (all must be green before merge):

| Workflow       | What it gates                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| `ci.yml`       | `npm ci → astro sync → lint → tsc → test:unit → build` (no secrets needed)                                      |
| `test.yaml`    | unit + integration against a real local Supabase (migrations + `supabase/seed.sql`), incl. ownership/IDOR tests |
| `e2e.yml`      | Playwright on the built app + local Supabase (sign-in → create object; user B can't open user A's object)       |
| `security.yml` | gitleaks secret scan (`.gitleaks.toml`) + dependency review (blocks new high/critical vulns)                    |
| `review.yaml`  | AI code review comment on the PR                                                                                |

`contract.yml` (paid OpenRouter) runs weekly / on demand only. `deploy.yml` deploys `main` to Cloudflare Workers.
Lint debt: a few rules are downgraded to `warn` for `src/**` (see the bottom of `eslint.config.js`) — never add to that list.

## Coding Style & Naming Conventions

TypeScript strict mode throughout (`astro/tsconfigs/strict`). React Compiler plugin is active — do not add manual `useMemo`/`useCallback` where the compiler handles it (`react-compiler/react-compiler: error`). Prefix intentionally unused variables with `_`. Remove `console.*` calls before committing (`no-console: warn`). Lint-staged runs `eslint --fix` and `prettier --write` automatically on each commit.

## Secrets & Configuration

Copy `.env.example` to `.env` for local development; copy it to `.dev.vars` as well for the Cloudflare workerd runtime. Never commit either file. Set `SUPABASE_URL` and `SUPABASE_KEY` as GitHub repository secrets for CI and as Cloudflare dashboard secrets for production.

## Commit & Pull Request Guidelines

Conventional Commits (`feat(scope): …`, `fix:`, `docs:`, `ci:`, `test:`). PRs target `main`. Line endings are LF (`.gitattributes`).
