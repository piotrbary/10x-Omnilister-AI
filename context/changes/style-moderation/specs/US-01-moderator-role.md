# Spec US-01: Rola moderatora

Epik: [../epic.md](../epic.md) · Historyjka: US-01 · Autor: Claude Opus (Anthropic) · Wersja: **v3**
(po 2 rundach review Codex `gpt-6.2-sol`, zob. [../reviews/US-01-review-codex.md](../reviews/US-01-review-codex.md)
i [../reviews/RESOLUTION.md](../reviews/RESOLUTION.md))
Zależności: brak. Blokuje: US-02, US-03, US-04.

## 0. Zasady wspólne dla wszystkich migracji epiku (obowiązują US-01…US-04)

- Każda funkcja: `SET search_path = ''` i **w pełni kwalifikowane nazwy** (`public.profiles`,
  `auth.uid()`, `public.styles%ROWTYPE`). Funkcje `SECURITY DEFINER` mają właściciela `postgres`
  (domyślny właściciel migracji Supabase).
- Po każdym `CREATE FUNCTION`: `REVOKE ALL ... FROM PUBLIC, anon;` i `GRANT EXECUTE ... TO authenticated;`
  w tej samej migracji.
- Polityki RLS używające `public.is_moderator()` mają `TO authenticated`.
- Ochrona kolumn zarządzanych przez system = **uprawnienia kolumnowe** (`REVOKE`/`GRANT` per kolumna),
  nie triggery z GUC. Supabase domyślnie nadaje `anon` i `authenticated` `ALL` na tabelach w `public`,
  więc zawsze najpierw `REVOKE INSERT, UPDATE ON <tabela> FROM anon, authenticated`.
- Test „efektywnych grantów” (`tests/integration/moderation/grants.test.ts`) łączy się z bazą
  **bezpośrednio przez SQL** (pakiet `pg`, dev dependency; URL `DB_URL` z `npx supabase status -o env`,
  w CI ustawiany w `test.yaml`), bo PostgREST nie wystawia `pg_catalog` (review r2 N1). Sprawdza dla
  `anon` i `authenticated`: `has_column_privilege` każdej chronionej kolumny oraz
  `has_function_privilege(..., 'EXECUTE')` każdej funkcji epiku (anon = false, authenticated = true).
- Normalizacja tekstu (komentarze, notatki) — jedna definicja w SQL i TS (review r2 N2):
  przycinamy wyłącznie znaki `[ \t\n\r\f\v]` z obu końców, długość liczymy w **punktach kodowych**.
  SQL (migracja US-01): `public.norm_text(t TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = ''` =
  `NULLIF(regexp_replace(t, '^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$', '', 'g'), '')`; `char_length` liczy punkty kodowe w UTF-8.
  TS (`src/lib/text.ts`): `normText()` z tym samym regexem oraz `cpLength = (s) => [...s].length`;
  schematy zod używają `.refine(s => cpLength(s) <= N)` zamiast `.max(N)` (`.max` liczy jednostki UTF-16).

## 1. Model danych

Migracja `supabase/migrations/20261123000001_add_profile_role.sql`:

```sql
ALTER TABLE public.profiles
  ADD COLUMN role TEXT NOT NULL DEFAULT 'user'
  CHECK (role IN ('user', 'moderator'));

-- profiles zapisują wyłącznie triggery SECURITY DEFINER i service role (initial schema).
-- Zamykamy to uprawnieniami, nie tylko brakiem polityki RLS.
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;

-- SECURITY INVOKER wystarcza: polityka "profiles select" pozwala czytać własny wiersz.
CREATE OR REPLACE FUNCTION public.is_moderator()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'moderator'
  );
$$;
REVOKE ALL ON FUNCTION public.is_moderator() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_moderator() TO authenticated;
```

- Brak triggera na `role` (v1 opierał się na `request.jwt.claim.role`, co przy braku ustawienia
  dawało `NULL` i przepuszczało zmianę — review #1).
- Funkcje `SECURITY DEFINER` z US-02…US-04 wywołują `public.is_moderator()`; w nich `auth.uid()`
  nadal zwraca wywołującego, a właściciel `postgres` omija RLS — wynik jest poprawny.
- Nadanie roli (runbook w README): w SQL Editorze Supabase
  `update public.profiles set role='moderator' where id='<uuid>';`.

## 2. Seed i fixture'y

`supabase/seed.sql` (wzorzec jak dla A/B, łącznie z `auth.identities`):
- `C` `33333333-3333-3333-3333-333333333333` `userc@test.local`
- `D` `44444444-4444-4444-4444-444444444444` `userd@test.local`
- `M` `55555555-5555-5555-5555-555555555555` `moderator@test.local`, potem
  `UPDATE public.profiles SET role='moderator' WHERE id='5555…';`

C i D są potrzebne dopiero w US-02, ale dodajemy je teraz, żeby seed zmieniał się raz
(odrzucona uwaga minor #6 — patrz RESOLUTION).

`tests/integration/setup.ts`: `TEST_USERS` += `C`, `D`, `M`.

## 3. Middleware i typy

- `src/env.d.ts`: `App.Locals.role: "user" | "moderator" | null` (`null` = gość).
- `src/middleware.ts`, dla zalogowanego: `select("role").eq("id", user.id).maybeSingle()`.
  - brak wiersza → `"user"`;
  - **błąd zapytania** → `locals.role = null` + flaga `locals.roleError = true`; trasy moderatora
    odpowiadają wtedy `503` (strona i API) — fail closed (review #4).
- Dopasowanie tras: `isUnder(path, base) = path === base || path.startsWith(base + "/")`
  (żeby `/moderationXYZ` nie łapało się na `/moderation`).
- `MODERATOR_ROUTES = ["/moderation", "/api/moderation"]`:
  gość + strona → `302 /auth/signin`; gość + API → `401 {error:"unauthorized"}`;
  rola ≠ `moderator` → `403` (strona: widok „Brak uprawnień”, API: `{error:"forbidden"}`).
- `src/lib/auth/roles.ts`: `isModerator(locals)`, `isUnder(path, base)`.

## 4. UI

- Link „Moderacja” w `Topbar.astro` i `AppNavBar.tsx` tylko dla `locals.role === "moderator"`.
- **Minimalna strona `src/pages/moderation/index.astro`** w tym samym PR (nagłówek
  „Moderacja” + „Kolejka pojawi się wkrótce”), żeby link od razu działał (review #6).

## 5. Testy

| AC | Test | Typ |
|---|---|---|
| 1 | `supabase.auth.signUp` nowego e-maila (`enable_confirmations=false` w `supabase/config.toml` → sesja od razu), potem `select role from profiles where id = auth.uid()` → wiersz istnieje i `role='user'`; sprzątanie przez `auth.admin.deleteUser` (klient serwisowy z `supabase status`) | integracyjny `tests/integration/moderation/role.test.ts` |
| 2 | Sesja A: `update profiles set role='moderator'` przez REST → błąd uprawnień; odczyt → `user`. Osobno: `has_column_privilege('authenticated','public.profiles','role','UPDATE') = false` (test działa nawet przy dodanej w przyszłości polityce UPDATE) | integracyjny + `grants.test.ts` |
| 3 | `onRequest` z prawdziwym cookie A (bez ręcznego `locals.role`): `/moderation` → 403, `/api/moderation/queue` → 403 JSON; cookie M: `/moderation` → 200 i `locals.role === "moderator"` | integracyjny |
| 3b | `/moderationx` z cookie A → nie 403 (dopasowanie granic) | jednostkowy `isUnder` |
| 3c | Atrapa klienta: `auth.getUser()` zwraca poprawnego użytkownika, a dopiero `from('profiles')…` zwraca błąd → 503 na `/moderation` i `/api/moderation/queue` (review r2 N1) | jednostkowy middleware |
| 4 | Gość: `/moderation` → 302 `/auth/signin`; `/api/moderation/queue` → 401 | integracyjny |
| 5 | A tworzy obiekt + zdjęcie + transformację (fixture), A je widzi (≥1 wiersz w każdej tabeli), M odpytuje te same `id` → bez błędu, 0 wierszy | integracyjny (test uprawnień, wymaganie 9) |
| 6 | Render: link „Moderacja” jest dla M, brak dla A i gościa | E2E (scenariusz epiku) |

## 6. Poza zakresem
UI zarządzania rolami, więcej niż dwie role, audyt nadania roli.
