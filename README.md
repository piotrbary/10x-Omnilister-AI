# Omnilister AI

> AI, które wie, że to konkretny samochód na Otomoto albo mieszkanie na Otodom — i poprawia zdjęcia pod cel sprzedażowy, a nie tylko pod efekt wizualny.

![Omnilister AI — Studio: ocena przed/po transformacji](./public/omnilister-home.jpg)

🔗 **Live:** [omnilister-ai.peter-be-cloud.workers.dev](https://omnilister-ai.peter-be-cloud.workers.dev)

## Czym jest Omnilister AI

Sprzedawcy na marketplace'ach (Vinted, Allegro, Otodom, Otomoto) tracą sprzedaż przez
słabe zdjęcia: źle skadrowane, nieostre, bez profesjonalnego tła. Istniejące edytory
i filtry działają **estetycznie, ale nie kontekstowo**.

Omnilister AI **ocenia, rekomenduje i transformuje** zdjęcia produktów tak, żeby obiekt
wyglądał profesjonalnie i atrakcyjnie dla kupującego — zachowując przy tym wierne
odzwierciedlenie rzeczywistych cech przedmiotu (zero halucynacji: aplikacja nie dodaje
cech, których produkt nie posiada).

### Jak to działa

1. **Biblioteka obiektów** — tworzysz obiekt (samochód / mieszkanie / rzecz), wgrywasz
   serię własnych zdjęć.
2. **Ocena jakości (quality score)** — AI ocenia każde zdjęcie na **8 wymiarach**
   (ostrość, oświetlenie, tło, cechy obiektu, uszkodzenia/defekty, napisy/etykiety,
   pokrycie kątów, sales readiness) z **wagami zależnymi od kategorii**. Próg
   „gotowe do publikacji" to **≥ 7/10**.
3. **Transformacja AI** — wybierasz gotowy styl (np. _Showroom_, _Outdoor Clean_,
   _White Studio_) lub piszesz własny prompt, a aplikacja generuje poprawioną wersję.
4. **Podgląd przed/po + gwarancja poprawy** — zapisać można tylko transformację, której
   `score_after > score_before` (niezmiennik egzekwowany po stronie serwera).
5. **Globalna biblioteka stylów** — dobre prompty publikujesz pod nazwą, dostępne dla
   wszystkich użytkowników.

> **Uwaga:** repozytorium nie ma jeszcze struktury z kursu AI Tech Leaders, ale spełnia
> minimalne wymagania projektowe opisane poniżej. Strukturę z kursu będzie miało za kilka dni :)

## Wymagania AI Tech Leaders

Wszystkie 10 wymagań obowiązkowych i wszystkie 4 „mile widziane” są spełnione. Sprawdzone w repozytorium i na produkcji: pliki istnieją, aplikacja odpowiada, a na czystość systemu projektowego jest automat w CI.

- **Aplikacja:** https://omnilister-ai.peter-be-cloud.workers.dev
- **Repozytorium:** https://github.com/piotrbary/10x-Omnilister-AI (publiczne)
- **System projektowy na żywo:** https://omnilister-ai.peter-be-cloud.workers.dev/design-system

| #   | Obszar                  | Wymaganie                                                                      | Status | Dowód                                                                                                                                                                                                                                                                                                                                                               | Dlaczego spełnione                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ----------------------- | ------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Produkt                 | Logowanie, min. 2 role, nikt nie widzi cudzych danych                          | ✅     | Supabase Auth; `profiles.role` (`user`/`moderator`); polityki RLS; [`src/middleware.ts`](src/middleware.ts); testy [`role.test.ts`](tests/integration/moderation/role.test.ts), [`photos-ownership.test.ts`](tests/integration/api/photos-ownership.test.ts)                                                                                                        | Każdy rekord ma właściciela, a baza (RLS) sama odcina cudze dane. Rola jest sprawdzana trzy razy: w middleware, w API i w funkcji bazy. Sprzedawca nie może nadać sobie roli moderatora, bo odebrano mu prawo zapisu tej kolumny.                                                                                                                                                           |
| 2   | Produkt                 | CRUD                                                                           | ✅     | API i strony dla obiektów ([`src/pages/api/objects`](src/pages/api/objects)), zdjęć i stylów ([`src/pages/api/styles`](src/pages/api/styles))                                                                                                                                                                                                                       | Sprzedawca dodaje, ogląda, edytuje i usuwa obiekty, zdjęcia oraz własne style.                                                                                                                                                                                                                                                                                                              |
| 3   | Produkt                 | Logika biznesowa                                                               | ✅     | Funkcje `report_style()` i `moderate_style()` w [`supabase/migrations`](supabase/migrations); [`src/lib/style-moderation.ts`](src/lib/style-moderation.ts); ocena jakości AI                                                                                                                                                                                        | Styl przechodzi przez statusy `active` → `under_review` → `hidden`. Po 3 zgłoszeniach jest ukrywany automatycznie. Decyzje moderatora wykrywają konflikt (409, jeśli ktoś zmienił styl w międzyczasie). Do tego ocena zdjęć 0–10 z progami 7 i 4 oraz limity zapytań.                                                                                                                       |
| 4   | Praca z agentami        | Opis produktu i backlog, epik z historyjkami i kryteriami akceptacji           | ✅     | [`context/foundation/prd.md`](context/foundation/prd.md) (problem, persona, MVP, Non-Goals); epik E-01 w [`epic.md`](context/changes/style-moderation/epic.md); issues [#13](https://github.com/piotrbary/10x-Omnilister-AI/issues/13)–[#17](https://github.com/piotrbary/10x-Omnilister-AI/issues/17) (zamknięte)                                                  | PRD opisuje problem, użytkownika, zakres MVP i to, czego świadomie nie robimy. Epik „Moderacja biblioteki stylów” ma 4 historyjki (US-01…US-04) z kryteriami akceptacji.                                                                                                                                                                                                                    |
| 5   | Praca z agentami        | Specyfikacje sprawdzone przez inny model                                       | ✅     | [`specs/US-01…04`](context/changes/style-moderation/specs); recenzje w [`reviews/`](context/changes/style-moderation/reviews) (US-01…04, round-2, `RESOLUTION.md`)                                                                                                                                                                                                  | Specyfikacje napisał Claude, a sprawdził je Codex (model OpenAI) w dwóch rundach. `RESOLUTION.md` pokazuje, jak rozwiązano każdą uwagę.                                                                                                                                                                                                                                                     |
| 6   | Praca z agentami        | Repo gotowe dla agentów: AGENTS.md, skille (min. 1 projektowy), hook           | ✅     | [`AGENTS.md`](AGENTS.md) (sekcja Skills & Hooks); skill projektowy [`.claude/skills/omnilister-db-change`](.claude/skills/omnilister-db-change/SKILL.md); hook `PostToolUse` w [`.claude/settings.json`](.claude/settings.json) i Husky pre-commit                                                                                                                  | AGENTS.md zawiera twarde reguły repo. Skill uczy agenta zmian w bazie w sposób typowy dla tego projektu (RLS, wzorzec funkcji, testy uprawnień, migracja przez workflow). Hook uruchamia powiązane testy po każdej edycji pliku przez agenta.                                                                                                                                               |
| 7   | Praca z agentami        | PR zrobiony przez agenta na podstawie specyfikacji, z review przed merge       | ✅     | [PR #48](https://github.com/piotrbary/10x-Omnilister-AI/pull/48) (US-04)                                                                                                                                                                                                                                                                                            | Agent (Claude Code) zbudował US-04 samodzielnie ze specyfikacji, bez dopytywania. W opisie PR każde kryterium akceptacji ma przypisany test. Przed merge było AI review w CI, odpowiedzi na nie i akceptacja właściciela.                                                                                                                                                                   |
| 8   | Jakość i bezpieczeństwo | CI na każdym PR: build, testy jednostkowe, integracyjne lub E2E                | ✅     | [`ci.yml`](.github/workflows/ci.yml), [`test.yaml`](.github/workflows/test.yaml), [`e2e.yml`](.github/workflows/e2e.yml); każdy PR od #43 ma zielone checki                                                                                                                                                                                                         | Każdy PR przechodzi lint, typecheck, build i testy jednostkowe. Testy integracyjne działają na prawdziwej lokalnej bazie Supabase, a Playwright E2E klika aplikację jak użytkownik (logowanie, zgłoszenie stylu, moderacja).                                                                                                                                                                |
| 9   | Jakość i bezpieczeństwo | Test uprawnień                                                                 | ✅     | [`role.test.ts`](tests/integration/moderation/role.test.ts), [`decision.test.ts`](tests/integration/moderation/decision.test.ts) (AC4), [`photos-ownership.test.ts`](tests/integration/api/photos-ownership.test.ts), [`private-photos.test.ts`](tests/integration/api/private-photos.test.ts), [`queue.test.ts`](tests/integration/moderation/queue.test.ts) (AC3) | Testy sprawdzają, że użytkownik A nie odczyta ani nie zmieni danych B, sprzedawca dostaje 403 przy operacjach moderatora, a moderator nie widzi prywatnych danych sprzedawców.                                                                                                                                                                                                              |
| 10  | Jakość i bezpieczeństwo | `security-notes.md`: uprawnienia agenta, sekrety, wynik próby prompt injection | ✅     | [`security-notes.md`](security-notes.md) §10 (uprawnienia agentów), §6 (sekrety), §11 (próby prompt injection)                                                                                                                                                                                                                                                      | Opisane są uprawnienia każdego agenta: Claude Code, Codex (tylko odczyt), AI review w CI i modele w aplikacji. Sekrety leżą w GitHub/Cloudflare i nigdy w repo. Wykonano dwie prawdziwe próby: AI review się obroniło ([PR #54](https://github.com/piotrbary/10x-Omnilister-AI/pull/54)), a model obrazu uległ, więc dodano trzy warstwy obrony i powtórzono test: atak został zablokowany. |
| 11  | Mile widziane           | Publiczny adres z opisanym rollbackiem                                         | ✅     | https://omnilister-ai.peter-be-cloud.workers.dev, [`docs/rollback.md`](docs/rollback.md), workflow [`rollback.yml`](.github/workflows/rollback.yml)                                                                                                                                                                                                                 | Aplikacja działa publicznie. Opisano, kiedy cofać kod, a kiedy poprawiać bazę nową migracją, a workflow cofa wersję jednym kliknięciem.                                                                                                                                                                                                                                                     |
| 12  | Mile widziane           | Wydanie 1.0 z changelogiem                                                     | ✅     | [Wydania](https://github.com/piotrbary/10x-Omnilister-AI/releases) v1.0.0 → v1.1.0 → v1.1.1 → v1.2.0 → v1.3.0; [`CHANGELOG.md`](CHANGELOG.md)                                                                                                                                                                                                                       | Każde wydanie ma tag i notatki na GitHubie, a changelog jest w formacie Keep a Changelog.                                                                                                                                                                                                                                                                                                   |
| 13  | Mile widziane           | Design system                                                                  | ✅     | [`Design.md`](Design.md), [`design-tokens.css`](src/styles/design-tokens.css), [`src/components/ui/`](src/components/ui), strona [`/design-system`](https://omnilister-ai.peter-be-cloud.workers.dev/design-system), `npm run lint:design` w CI                                                                                                                     | To własny system Omnilister, inspirowany Notion: tokeny, komponenty, wzorce i zasady dostępności. Kontrast WCAG AA sprawdza test. Wszystkie ekrany go używają (61 plików bez błędów), a strażnik w CI blokuje surowe kolory.                                                                                                                                                                |
| 14  | Mile widziane           | Skanowanie sekretów i zależności w CI                                          | ✅     | [`security.yml`](.github/workflows/security.yml) (gitleaks, dependency review), Dependabot                                                                                                                                                                                                                                                                          | Każdy PR jest skanowany pod kątem wycieku sekretów i podatnych zależności.                                                                                                                                                                                                                                                                                                                  |

## Przykłady transformacji

**Samochód** — styl _Showroom_. Ocena przed: **3.5** → po: **6.6** (tło 2.0 → 7.0,
oświetlenie 4.0 → 8.0), przy zachowaniu wszystkich cech pojazdu.

![Transformacja samochodu — ocena przed/po](./public/omnilister-transform-car.jpg)

**Nieruchomość** — styl _Homestage_: profesjonalne uprzątnięcie i doświetlenie wnętrza.

![Transformacja mieszkania — homestaging](./public/omnilister-transform-apartment.jpg)

## Wynik analizy MVP (10xBuilder)

Projekt został przeanalizowany względem minimalnych wymagań technicznych bloku 10xBuilder.

**Status: 5/5 = 100% ✅**

| #   | Kryterium                           | Status | Dowód                                                                                                         |
| --- | ----------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------- |
| 1   | **CRUD**                            | ✅     | `objects` (C/R/U) + `photos` (C/R/D) na trwałych danych Supabase — `src/pages/api/objects/**`                 |
| 2   | **Logika biznesowa**                | ✅     | Ważony quality score na 8 wymiarach (`src/lib/quality-scoring.ts`) + niezmiennik `score_after > score_before` |
| 3   | **Testy adresujące ryzyko**         | ✅     | Plan: `context/foundation/test-plan.md` (7 ryzyk); testy mapują Risk #3/#4/#5 (`tests/integration/**`)        |
| 4   | **Uwierzytelnianie per użytkownik** | ✅     | Supabase Auth + `src/middleware.ts`; zasoby zakresowane `.eq("user_id", …)`, RLS zweryfikowane testem IDOR    |
| 5   | **Dokumentacja**                    | ✅     | Fundament w `context/foundation/` (PRD, roadmap, tech-stack, test-plan) + ten README                          |

> Drobne usprawnienie do rozważenia: dodanie endpointu `DELETE /api/objects/[objectId]`
> (dziś `objects` mają C/R/U, a usuwanie kaskadowo dotyczy zdjęć) — dla jednoznacznego
> kompletu CRUD na jednej encji.

## Stack technologiczny

- [Astro](https://astro.build/) v7 — framework z renderowaniem server-first
- [React](https://react.dev/) v19 — interaktywne komponenty (edytor)
- [TypeScript](https://www.typescriptlang.org/) v5 — type-safe
- [Tailwind CSS](https://tailwindcss.com/) v4 — warstwa stylów
- [Supabase](https://supabase.com/) — Auth, Postgres (RLS) i Storage
- [OpenRouter](https://openrouter.ai/) — dostęp do modeli AI (vision + transformacja obrazu)
- [Cloudflare Workers](https://workers.cloudflare.com/) — deployment na edge

## Prerequisites

- Node.js 24 (zgodnie z `.nvmrc`; `.npmrc` używa `--use-system-ca`, które wymaga Node ≥ 22.15)
- npm

## Getting Started

1. Sklonuj repozytorium:

```bash
git clone https://github.com/piotrbary/10x-Omnilister-AI.git
cd 10x-Omnilister-AI
```

2. Zainstaluj zależności:

```bash
npm install
```

3. Skonfiguruj Supabase i zmienne środowiskowe — patrz [Supabase Configuration](#supabase-configuration).

4. Utwórz plik `.dev.vars` z sekretami dla lokalnego Cloudflare dev:

```bash
cp .env.example .dev.vars
```

Ustaw też `OPENROUTER_API_KEY` (jedyny klucz wymagany dla funkcji AI).

5. Uruchom serwer deweloperski:

```bash
npm run dev
```

## Available Scripts

- `npm run dev` — serwer deweloperski (runtime Cloudflare workerd)
- `npm run build` — build produkcyjny
- `npm run preview` — podgląd buildu produkcyjnego
- `npm run test` — testy (Vitest)
- `npm run lint` — ESLint z regułami type-checked
- `npm run lint:fix` — auto-fix ESLint
- `npm run format` — Prettier
- `npm run deploy` — deploy na Cloudflare Workers (uruchom `npm run build` najpierw)

## Project Structure

```md
.
├── src/
│ ├── layouts/ # Astro layouts
│ ├── pages/ # Astro pages
│ │ └── api/ # API endpoints (objects, photos, styles, transformations, auth)
│ ├── components/ # UI (Astro & React) — edytor, biblioteka obiektów, auth
│ ├── lib/ # Logika domenowa (quality-scoring, transformation-processor, openrouter)
│ └── types/ # Typy TypeScript (w tym database.generated.ts)
├── tests/ # Testy integracyjne (risk-first)
├── context/ # Fundament 10x (PRD, roadmap, test-plan, …)
├── public/ # Public assets
└── wrangler.jsonc # Cloudflare Workers config
```

## Supabase Configuration

Projekt używa [Supabase](https://supabase.com/) do uwierzytelniania, bazy Postgres (z RLS)
oraz Storage na zdjęcia. Zmienne środowiskowe deklarowane są przez schemat `astro:env`
i traktowane jako **server-only secrets** — nigdy nie trafiają do klienta.

### Cloud Supabase

Dodaj do `.env` i `.dev.vars`:

| Variable             | Description                                              |
| -------------------- | -------------------------------------------------------- |
| `SUPABASE_URL`       | Project URL z Supabase dashboard → Settings → API        |
| `SUPABASE_KEY`       | `anon` public key z Supabase dashboard → Settings → API  |
| `OPENROUTER_API_KEY` | Klucz API z [openrouter.ai](https://openrouter.ai/) (AI) |

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon-key>
OPENROUTER_API_KEY=<openrouter-key>
```

### Auth routes

| Route                 | Description                                        |
| --------------------- | -------------------------------------------------- |
| `/auth/signin`        | Logowanie email/hasło                              |
| `/auth/signup`        | Rejestracja email/hasło                            |
| `/auth/confirm-email` | Strona „sprawdź skrzynkę" po rejestracji           |
| `/dashboard`          | Strona chroniona (przekierowuje na `/auth/signin`) |

Ochrona tras jest w `src/middleware.ts` (tablica `PROTECTED_ROUTES`).

## Role i moderacja

Aplikacja ma dwie role zapisane w `profiles.role`:

| Rola              | Co może                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| `user` (domyślna) | własne obiekty, zdjęcia, transformacje i style; zgłaszanie cudzych stylów                               |
| `moderator`       | dodatkowo panel `/moderation` (kolejka zgłoszonych stylów); **nie** widzi prywatnych danych sprzedawców |

Roli nie da się zmienić z poziomu aplikacji ani API: uprawnienia `INSERT`/`UPDATE` na `profiles` są odebrane rolom `anon` i `authenticated`. Moderatora nadaje się ręcznie w **Supabase → SQL Editor**:

```sql
update public.profiles set role = 'moderator'
where id = (select id from auth.users where email = 'ktos@example.com');
```

Lokalnie (`supabase/seed.sql`) moderatorem jest `moderator@test.local` / `testpass123`.

## Deployment

Projekt deployuje się na [Cloudflare Workers](https://workers.cloudflare.com/).

```bash
npm run build
npm run deploy
```

Ustaw `SUPABASE_URL`, `SUPABASE_KEY` i `OPENROUTER_API_KEY` jako sekrety w Cloudflare
(`npx wrangler secret put <NAME>`).

W praktyce produkcja jest obsługiwana przez GitHub Actions:

| Co            | Jak                                                                                     |
| ------------- | --------------------------------------------------------------------------------------- |
| Deploy        | automatycznie po merge do `main` (`deploy.yml`)                                         |
| Migracje bazy | ręcznie: _Migrate production DB_, najpierw `dry_run` (`migrate.yml`)                    |
| Rollback      | _Rollback production_ (`rollback.yml`), procedura: [docs/rollback.md](docs/rollback.md) |

Wersje i zmiany: [CHANGELOG.md](CHANGELOG.md). Bezpieczeństwo: [security-notes.md](security-notes.md).

## CI/CD — AI Code Review (10xChampion)

Repozytorium ma trzy workflowy GitHub Actions: **Tests**, **CI** i **AI Code Review**.
Najciekawszy jest własny reviewer (`packages/code-reviewer`): na każdym pull requeście
analizuje diff modelem AI i **publikuje recenzję jako komentarz w PR** — z eskalacją
(`gpt-4o-mini` → re-review `gpt-4o`) i poziomami ważności (`critical` / `major` / `minor`).

**Recenzja AI publikowana automatycznie w komentarzu PR** — wykrywa np. off-by-one
w pętli i potencjalne dzielenie przez zero, z konkretną rekomendacją naprawy:

![AI Code Review jako komentarz w PR](./champion_badge_requirements_CICD/champion_CI_CD_code_review_pr_comment.jpg)

**Log agenta recenzującego** — diff dzielony na chunki, każdy oceniany osobno
(`Approved: true/false` + lista uwag z numerami linii):

![Log uruchomienia agenta AI Code Review](./champion_badge_requirements_CICD/code_review_run_agent.jpg)

**Historia uruchomień workflow** (Tests / CI / AI Code Review) na PR-ach i `main`:

![Lista uruchomień CI i recenzji](./champion_badge_requirements_CICD/LIST_OF_CODEREVEIWS_ADN_TEST_ci.jpg)

## Architekt — raport

Raport wymagany na Badge Architekt: [context/architect-report.md](./context/architect-report.md)

## License

© 2026 Piotr Barylak. Wszystkie prawa zastrzeżone.
