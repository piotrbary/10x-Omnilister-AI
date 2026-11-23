# Rozstrzygnięcie review specyfikacji: runda 1

- Autor specyfikacji: **Claude Opus 5.5** (Anthropic, Claude Code)
- Reviewer: **GPT `gpt-6.2-sol`** (OpenAI, Codex CLI 0.171, sandbox `read-only`)
- Data: 2026-11-23 · Prompt: [REVIEW-PROMPT.md](./REVIEW-PROMPT.md)
- Raporty: [US-01](./US-01-review-codex.md) · [US-02](./US-02-review-codex.md) ·
  [US-03](./US-03-review-codex.md) · [US-04](./US-04-review-codex.md)
- Werdykt rundy 1: 4× **REQUEST CHANGES** (37 uwag: 6 blocker, 27 major, 4 minor).
  Po zmianach specyfikacje mają wersję **v2**.

**Przebieg nieudany (runda 0):** pierwsze uruchomienie skończyło się błędem logowania.
Drugie dało raporty bez treści specyfikacji, bo sandbox Codexa na Windows zablokował odczyt
plików lokalnych, a model sięgnął do `main` na GitHubie, gdzie specyfikacji jeszcze nie ma.
Mimo to sam znalazł błąd `POST /report` (fałszywe `200` przy 0 zmienionych wierszach), który
opisuje `change.md`. W rundzie 1 treść plików była wklejona do promptu.

## Wnioski przekrojowe (dotyczą wielu specyfikacji)

| Temat | Uwagi | Decyzja | Zmiana |
|---|---|---|---|
| `SECURITY DEFINER` z `search_path = public` i nazwami bez schematu | 01#2, 02#5, 04#3 | ✅ przyjęte | US-01 §0: `search_path = ''`, nazwy w pełni kwalifikowane, `REVOKE … FROM PUBLIC, anon`; `is_moderator()` jako `SECURITY INVOKER` |
| Ochrona kolumn systemowych triggerem z GUC lub `request.jwt.claim.role` | 01#1, 04#1, 04#3 | ✅ przyjęte | Uprawnienia kolumnowe (`REVOKE INSERT, UPDATE` i `GRANT` per kolumna) na `profiles` i `styles`, triggery usunięte, test `grants.test.ts` z `has_column_privilege` |
| Moderator czyta `reporter_user_id` i cudze prywatne style przez REST | 01#3, 02#4, 03#1, 03#2, 04#4 | ✅ przyjęte (blocker) | Brak polityk SELECT dla moderatora na `styles` i `style_reports`; kolejkę zwraca RPC `moderation_queue()` z samymi polami `QueueItem` |
| Polityki z `is_moderator()` bez `TO authenticated` | 01#2, 02#5, 03#3 | ✅ przyjęte | Każda taka polityka ma `TO authenticated` |
| Walidacja tylko w zod, bezpośrednie RPC ją omija | 02#1, 04#2 | ✅ przyjęte (blocker) | `CHECK` na `style_reports`, walidacja `p_action` i `p_note` z obsługą `NULL` w `moderate_style`; długość liczona po `btrim` w SQL i w zod |
| Okno między US-02 a US-04 (ukryte widoczne, autor ustawia status) | 02#2 | ✅ przyjęte (blocker) | Status, uprawnienia kolumnowe i polityka widoczności idą razem w migracji US-02 |
| Testy przechodzą „na pusto” albo sprawdzają tylko kod HTTP | 01#5, 03#2, 03#6, 04#7, 04#9 | ✅ przyjęte | Asercje stanu w bazie (klient serwisowy), migawka przed i po dla 403/409/400, pozytywne asercje pól, fixture'y z prawdziwymi wierszami |
| Parytet TS↔SQL nie rozróżnia n=1/n=2 i ponowienia; oczekiwania brane z kodu | 02#8, 04#7 | ✅ przyjęte | Oczekiwania z tabeli epiku jako osobny fixture, przypadki n = 0, 1, 2 i ponowienie; komórki US-04 jako `it.todo` |
| Wyścigi: tylko stan końcowy | 02#8, 04#7 | ✅ przyjęte | Dokładnie 1 `auto_hide`, równoległe ponowienie, równoległe `hide` (200 + 409, 1 wpis) |

## Decyzje szczegółowe

| Uwaga | Decyzja | Uzasadnienie / zmiana |
|---|---|---|
| 01#4 obsługa błędu odczytu roli, granice tras | ✅ | Fail closed: 503 na trasach moderatora; `isUnder()` dopasowuje dokładnie albo po `/`; testy z prawdziwymi sesjami A i M |
| 01#5 AC1: jak zarejestrować konto w teście | ✅ | `signUp` działa od razu (`enable_confirmations=false`), sprzątanie przez `auth.admin.deleteUser` |
| 01#6a C i D dopiero w US-02 | ❌ odrzucone (minor) | Seed zmieniamy raz, a dwa dodatkowe konta testowe niczego nie psują |
| 01#6b placeholder `/moderation` | ✅ | Minimalna strona w PR US-01 |
| 02#3 backfill starych flag | ✅ | Stare flagi odrzucamy, bo autor mógł je zapisać i nie mają powodu. Wszystko startuje jako `active`. AC9 w epiku zaktualizowane |
| 02#6 kolizja 200 vs 409 po ukryciu, wyciek istnienia | ✅ (wariant) | Ukryty styl daje 404 dla wszystkich poza autorem, więc nie zdradza istnienia wiersza. Epik: AC6 zmienione z 409 na 404. Walidacja UUID daje 400 |
| 02#7 `FOR UPDATE` przed sprawdzeniem widoczności | ✅ | Warunek widoczności jest w zapytaniu blokującym |
| 02#9 `reported_by_me`, `is_system` | ✅ | Jawny filtr `reporter_user_id = user.id`; pole `is_system` w odpowiedzi |
| 02#10 CI nie uruchamia integracji | ⚠️ częściowo | Codex nie dostał `.github/workflows/test.yaml`, który już startuje Supabase i odpala `npm test`. Zielony workflow `Tests` na PR wpisany jako warunek ukończenia; jego obecny czerwony stan na `main` jest osobnym zadaniem CI |
| 02#11 `open_reports` w odpowiedzi | ✅ | Usunięte z odpowiedzi RPC i HTTP |
| 03#4 sortowanie i limit poza SQL, `!inner` | ✅ | Agregacja, `ORDER BY … NULLS LAST, id`, `LIMIT 101` w SQL; `LEFT JOIN` |
| 03#5 niejednoznaczny fixture „3 zgł. w under_review” | ✅ | Fixture 2/2/1 w `under_review`, styl z 3 zgłoszeniami tylko w `hidden` |
| 03#6 `author_short_id` dla stylu systemowego | ✅ | Style systemowe są wykluczone z kolejki i z `moderate_style` (pytanie 04/1: **nie**, moderator nie ukrywa presetów) |
| 03#7 wyłączone przyciski w US-03 | ✅ | Przeniesione do US-04 |
| 04#5 / 04#10 `from` w odpowiedzi 409 | ✅ | Uproszczone do `{error:"invalid_transition"}` |
| 04#6 brak ścieżki UI dla `active → hidden` | ✅ (zawężenie zakresu) | Przejście usunięte z tabeli w epiku: moderator decyduje tylko o pozycjach z kolejki. Styl `active` może zgłosić jak każdy użytkownik |
| 04#8 `ON DELETE CASCADE` kasuje historię | ✅ | `style_id … ON DELETE SET NULL` oraz migawki `style_name` i `style_owner_id`; retencja bezterminowa (pytanie 04/2) |

---

# Runda 2 (specyfikacje v2 → v3)

Raport: [round-2-review-codex.md](./round-2-review-codex.md). Werdykty: US-01 **APPROVE WITH CHANGES**,
US-02/03/04 **REQUEST CHANGES**. Z rundy 1: 18 uwag zamkniętych, 1 odrzucona zasadnie, 18 otwartych
(głównie brakujące testy). Nowe: 7 (1 minor, 6 major).

| Uwaga r2 | Decyzja | Zmiana w v3 |
|---|---|---|
| N1 testy grantów przez PostgREST niewykonalne; test 503 nie izoluje błędu roli | ✅ | Bezpośrednie połączenie SQL (`pg`, `DB_URL` z `supabase status`) dla `has_column_privilege` i `has_function_privilege` (anon i authenticated); atrapa: `getUser` działa, a błąd zwraca dopiero `profiles` |
| N2 `btrim` ≠ JS `trim()`, `char_length` ≠ zod `.max` (emoji) | ✅ | Jedna definicja: `public.norm_text()` i `src/lib/text.ts` (te same znaki białe, długość w punktach kodowych); testy z tabulatorami i emoji na granicach |
| N3 `reported_by_me` zgubione po `max_rows = 1000` | ✅ | Zapytanie zawężone do `style_id` z bieżącej odpowiedzi |
| N4 drugi `jsonb_agg` gubi kolejność | ✅ | `jsonb_agg(e ORDER BY i)`; test 101 pozycji sprawdza kolejność id |
| N5 `hide` i `restore` mogą przejść oba | ✅ | Optimistic locking: `styles.moderation_version` (trigger przy zmianie treści lub statusu, jawne podbicie przy nowym zgłoszeniu), `p_expected_version` w RPC, 409 `stale_version`; testy wszystkich par i powrotu do tego samego statusu |
| N6 409 zdradza istnienie cudzego prywatnego stylu | ✅ | Warunek widoczności w zapytaniu blokującym, identyczne 404 dla prywatnego `active` i nieistniejącego UUID |
| N7 nierozróżnialne wpisy po `SET NULL`, `actor_id NULL` niejednoznaczne | ✅ | `style_id` i `actor_id` jako migawki bez FK, `style_version`, `CHECK ((action='auto_hide') = (actor_id IS NULL))` |
| Pytanie: dostęp do ukrytych pozycji ponad 100 | ✅ | `p_offset` w RPC, `next_offset` w API, przycisk „Pokaż kolejne” |
| Pytanie: której wersji dotyczy decyzja | ✅ | Tej, którą moderator oglądał (`version` z kolejki); edycja przez autora unieważnia decyzję |
| Otwarte r1: testy EXECUTE dla anon, 503, migracja starych flag, wyścig zgłoszenie–decyzja, różni zgłaszający, „Zgłoszono” w UI, prywatny styl w kolejce vs REST, anonimowy odczyt `styles`, zero zgłoszeń w kolejce, `reports[].reason`, autor w karcie, pełne ciała odpowiedzi, workflow E2E | ✅ | Dopisane wiersze testów w tabelach §6/§4 każdej specyfikacji (oznaczone „review r2”); workflow E2E opisany w US-04 §7 jako zależność |

Kolejna runda review jest opcjonalna. Wszystkie blockery i major z obu rund są zaadresowane w v3.
