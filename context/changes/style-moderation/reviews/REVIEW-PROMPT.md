# Prompt do review specyfikacji (model inny niż autor)

Autor specyfikacji: Claude Opus (Anthropic). Reviewer: Gemini (Google) przez Gemini CLI.
Uruchomienie (z katalogu repo), osobno dla każdej specyfikacji:

```bash
gemini -p "$(cat context/changes/style-moderation/reviews/REVIEW-PROMPT.md) SPEC: @context/changes/style-moderation/specs/US-0X-....md" \
  > context/changes/style-moderation/reviews/US-0X-review-gemini.md
```

---

Jesteś senior inżynierem robiącym review specyfikacji przed implementacją przez agenta AI.
Projekt: Omnilister AI (Astro 6 SSR + React 19 + Supabase Postgres z RLS + Cloudflare Workers).

Kontekst do przeczytania:
- @context/changes/style-moderation/epic.md (epik, maszyna stanów, kryteria akceptacji)
- @supabase/migrations/20260530000000_initial_schema.sql (obecne RLS)
- @supabase/migrations/20260531000001_add_styles_report_columns.sql
- @src/pages/api/styles/[styleId]/report.ts
- @src/pages/api/styles/index.ts
- @src/middleware.ts
- @tests/integration/setup.ts

Oceń wskazaną SPEC pod kątem:
1. **Bezpieczeństwo / uprawnienia** — czy da się obejść rolę, RLS, SECURITY DEFINER (search_path,
   GRANT/REVOKE), wyciek danych między użytkownikami, eskalacja do moderatora.
2. **Poprawność** — wyścigi, transakcje, zgodność z tabelą stanów w epiku, błędy SQL/PostgREST
   (np. nazwy ustawień `request.jwt.claims`), kody HTTP.
3. **Pokrycie kryteriów akceptacji** — czy każde AC z epiku ma test, czy testy faktycznie by
   wykryły regresję.
4. **Wykonalność dla agenta** — niejasności, brakujące decyzje, sprzeczności z innymi specami.
5. **Zakres** — rzeczy zbędne dla MVP.

Format odpowiedzi (Markdown, po polsku):
- `## Werdykt`: APPROVE / APPROVE WITH CHANGES / REQUEST CHANGES + 1 zdanie.
- `## Uwagi` — tabela: `# | Waga (blocker/major/minor) | Sekcja | Problem | Proponowana zmiana`.
- `## Pytania do autora` (opcjonalnie).
Nie przepisuj całej specyfikacji. Nie wymyślaj plików, których nie widzisz — jeśli czegoś
nie możesz zweryfikować, napisz to wprost.
