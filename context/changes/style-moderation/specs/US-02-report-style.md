# Spec US-02: Zgłoszenie stylu

Epik: [../epic.md](../epic.md) · Historyjka: US-02 · Autor: Claude Opus (Anthropic) · Wersja: **v3**
(po 2 rundach review Codex, zob. [../reviews/US-02-review-codex.md](../reviews/US-02-review-codex.md),
[../reviews/RESOLUTION.md](../reviews/RESOLUTION.md))
Zależności: US-01 (zasady §0 z US-01 obowiązują). Blokuje: US-03, US-04.

## 1. Gdzie żyje reguła

- **Autorytet = baza**: `report_style()` (`SECURITY DEFINER`) liczy otwarte zgłoszenia i zmienia
  status w jednej transakcji, pod blokadą `FOR UPDATE` na stylu. Wszystkie reguły wejścia
  (powód, komentarz) są też w `CHECK` tabeli — bezpośrednie RPC ich nie obejdzie (review #1).
- **`src/lib/style-moderation.ts`** — czysta funkcja
  `transition(status, event, { openReports, alreadyReportedByActor })` z tabelą przejść z epiku.
  Używa jej UI (które przyciski pokazać) i testy jednostkowe. Stała `AUTO_HIDE_THRESHOLD = 3`
  i schemat zod `ReportInput` są eksportowane stąd (jedno miejsce w TS).
- **Test parytetu** (`tests/integration/moderation/parity.test.ts`): oczekiwania pochodzą z tabeli
  epiku zapisanej jako fixture (`tests/fixtures/moderation-transitions.ts`), **nie** z `transition()`.
  Dla zdarzenia `report` przypadki n = 0, 1, 2 oraz ponowienie; dla każdej komórki test sprawdza
  i `transition()`, i RPC. Komórki `hide`/`restore` są `it.todo` do czasu US-04 (review #8).

## 2. Model danych

Migracja `20261123000002_style_moderation.sql` — **wdraża razem** status, ochronę kolumn i widoczność,
żeby po samym US-02 nie było okna, w którym autor ustawia status albo ukryte style są widoczne (review #2):

```sql
ALTER TABLE public.styles
  ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'active'
  CHECK (moderation_status IN ('active', 'under_review', 'hidden'));

-- Stare flagi odrzucamy: były zapisywalne przez autora (review #3), więc niewiarygodne,
-- i nie mają powodu zgłoszenia. Wszystkie style startują jako 'active'.
ALTER TABLE public.styles DROP COLUMN is_reported, DROP COLUMN reporter_user_id;

-- Wersja pozycji moderacji (optimistic locking) + trigger — definicja w US-04 §1a.
ALTER TABLE public.styles ADD COLUMN moderation_version INT NOT NULL DEFAULT 0;

-- Kolumny zarządzane przez system: moderation_status, moderation_version, usage_count,
-- user_id (po INSERT), id, daty.
REVOKE INSERT, UPDATE ON public.styles FROM anon, authenticated;
GRANT INSERT (name, category, prompt, description, is_public, user_id) ON public.styles TO authenticated;
GRANT UPDATE (name, category, prompt, description, is_public)          ON public.styles TO authenticated;

-- Widoczność: ukryty styl widzi tylko autor (moderator dostaje go przez RPC kolejki, US-03).
DROP POLICY "styles select" ON public.styles;
CREATE POLICY "styles select" ON public.styles FOR SELECT
  USING ((is_public = true AND moderation_status <> 'hidden') OR user_id = auth.uid());

CREATE TABLE public.style_reports (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  style_id         UUID        NOT NULL REFERENCES public.styles(id) ON DELETE CASCADE,
  reporter_user_id UUID        NOT NULL REFERENCES auth.users(id)    ON DELETE CASCADE,
  reason           TEXT        NOT NULL CHECK (reason IN
                     ('hallucination','spam','offensive','prompt_injection','other')),
  comment          TEXT,
  status           TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at      TIMESTAMPTZ,
  -- comment zapisywany już znormalizowany (public.norm_text, US-01 §0).
  -- 'other' wymaga 10–500 punktów kodowych, reszta 1–500 lub NULL.
  CONSTRAINT style_reports_comment_norm CHECK (comment IS NULL OR comment = public.norm_text(comment)),
  CONSTRAINT style_reports_comment_len  CHECK (comment IS NULL OR char_length(comment) <= 500),
  CONSTRAINT style_reports_other_needs_comment CHECK (
    reason <> 'other' OR (comment IS NOT NULL AND char_length(comment) BETWEEN 10 AND 500))
);
CREATE UNIQUE INDEX style_reports_one_open
  ON public.style_reports (style_id, reporter_user_id) WHERE status = 'open';
CREATE INDEX idx_style_reports_style_open ON public.style_reports (style_id) WHERE status = 'open';

ALTER TABLE public.style_reports ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.style_reports FROM anon, authenticated;
-- Każdy widzi WYŁĄCZNIE własne zgłoszenia — także moderator (anonimowość, review #4).
CREATE POLICY "style_reports select own" ON public.style_reports FOR SELECT TO authenticated
  USING (reporter_user_id = auth.uid());
```

`moderation_actions` powstaje w US-04 (tu zapisujemy tylko `auto_hide`, więc tabela jest potrzebna
już teraz — tworzymy ją w tej migracji, definicja w US-04 §1, polityki też tam).

## 3. RPC `report_style`

```sql
CREATE OR REPLACE FUNCTION public.report_style(
  p_style_id UUID, p_reason TEXT, p_comment TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid     UUID := auth.uid();
  v_style   public.styles%ROWTYPE;
  v_open    INT;
  v_created BOOLEAN;
  c_threshold CONSTANT INT := 3;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE = '28000'; END IF;

  -- Warunek widoczności W zapytaniu blokującym: cudzy prywatny / ukryty styl nie jest blokowany
  -- i daje 404 bez czekania na lock (review #7). Autor widzi swój styl, ale zgłosić go nie może.
  SELECT * INTO v_style FROM public.styles s
   WHERE s.id = p_style_id
     AND ((s.is_public AND s.moderation_status <> 'hidden') OR s.user_id = v_uid)
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'style_not_found' USING ERRCODE = 'P0002'; END IF;
  IF v_style.user_id IS NULL  THEN RAISE EXCEPTION 'cannot_report_system_style' USING ERRCODE = '22023'; END IF;
  IF v_style.user_id = v_uid  THEN RAISE EXCEPTION 'cannot_report_own_style'    USING ERRCODE = '22023'; END IF;

  -- CHECK-i tabeli walidują reason/comment; naruszenie → SQLSTATE 23514 → API 400.
  INSERT INTO public.style_reports (style_id, reporter_user_id, reason, comment)
  VALUES (p_style_id, v_uid, p_reason, public.norm_text(p_comment))
  ON CONFLICT (style_id, reporter_user_id) WHERE status = 'open' DO NOTHING;
  v_created := FOUND;

  IF v_created THEN
    SELECT count(*) INTO v_open FROM public.style_reports
     WHERE style_id = p_style_id AND status = 'open';
    IF v_open >= c_threshold THEN
      UPDATE public.styles SET moderation_status = 'hidden' WHERE id = p_style_id;
      INSERT INTO public.moderation_actions
        (style_id, style_name, style_owner_id, actor_id, style_version, action, from_status, to_status)
      VALUES (p_style_id, v_style.name, v_style.user_id, NULL, v_style.moderation_version,
              'auto_hide', v_style.moderation_status, 'hidden');
    ELSIF v_style.moderation_status = 'active' THEN
      UPDATE public.styles SET moderation_status = 'under_review' WHERE id = p_style_id;
    ELSE
      -- Nowe zgłoszenie bez zmiany statusu też zmienia pozycję kolejki → podbija wersję
      -- (zmiany statusu podbija trigger, US-04 §1a).
      UPDATE public.styles SET moderation_version = moderation_version + 1 WHERE id = p_style_id;
    END IF;
  END IF;

  -- Bez liczby zgłoszeń w odpowiedzi (review #11).
  RETURN jsonb_build_object('created', v_created);
END;
$$;
REVOKE ALL ON FUNCTION public.report_style(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_style(UUID, TEXT, TEXT) TO authenticated;
```

Funkcja działa jako `postgres`, więc omija uprawnienia kolumnowe z §2 — to jedyna droga zmiany statusu
(obok `moderate_style` z US-04). Istniejący trigger `styles_usage_count_guard` nie dotyczy `moderation_status`.

## 4. API

`POST /api/styles/[styleId]/report`:
- `styleId` walidowany `z.string().uuid()` → 400 `invalid_style_id` (review #6).
- Body: `ReportInput` z `src/lib/style-moderation.ts` (te same granice co `CHECK`, po `trim()`);
  niepoprawny JSON → 400 `invalid_json`; błąd walidacji → 400 `{error:"invalid_input", details}`.
- `supabase.rpc("report_style", …)`; mapowanie po `error.message` / `error.code`:

| Błąd | HTTP | Body |
|---|---|---|
| brak sesji (handler) | 401 | `{error:"unauthorized"}` |
| `style_not_found` | 404 | `{error:"style_not_found"}` |
| `cannot_report_system_style` / `cannot_report_own_style` | 400 | `{error:<kod>}` |
| SQLSTATE `23514` (CHECK) | 400 | `{error:"invalid_input"}` |
| inne | 500 | `{error:"internal_error"}` (bez surowego komunikatu bazy) |
| sukces, `created=true` / `false` | 201 / 200 | `{ok:true}` |

`GET /api/styles` (zmiany):
- usuwa `is_reported`; dodaje `is_system: row.user_id === null`,
  `moderation_status` **tylko** gdy `is_mine`,
  `reported_by_me`: osobne zapytanie `style_reports.select("style_id").eq("status","open").eq("reporter_user_id", user.id)
  .in("style_id", <id stylów z tej odpowiedzi>)` — jawny filtr po użytkowniku i po wynikach strony,
  więc limit PostgREST `max_rows = 1000` nie zgubi oznaczeń (review r2 N3).

## 5. UI (`StyleLibrary.tsx`)

- „Zgłoś” niewidoczny dla `is_mine` i `is_system`; po zgłoszeniu i przy `reported_by_me` plakietka „Zgłoszono”.
- Dialog: radio z 5 powodami (polskie etykiety) + textarea (wymagana dla „Inny”, licznik znaków).
- 404 po kliknięciu → toast „Ten styl nie jest już dostępny” i odświeżenie listy.
- Dla `is_mine && moderation_status === "hidden"` plakietka „Ukryty przez moderatora”.

## 6. Testy

Każdy test tworzy własny styl przez API jako A (`uniqueId`), sprzątanie w `afterAll`.

| AC | Test | Typ |
|---|---|---|
| 1 | B zgłasza publiczny styl A → 201; **w bazie** (klient serwisowy) 1 zgłoszenie B, status `under_review` | integracyjny `tests/integration/moderation/report.test.ts` |
| 2 | B ponawia → 200; nadal 1 zgłoszenie. Równoległe ponowienie B ×2 (`Promise.all`) → jedno 201 + jedno 200 albo 200+200, zawsze 1 wiersz | integracyjny |
| 3 | A zgłasza swój styl → 400 `cannot_report_own_style`, 0 zgłoszeń | integracyjny |
| 4 | B zgłasza styl systemowy → 400 `cannot_report_system_style` | integracyjny |
| 5 | B, C, D zgłaszają sekwencyjnie → `hidden`, 3 otwarte zgłoszenia, **dokładnie 1** `auto_hide` z `actor_id IS NULL` | integracyjny |
| 5b | B zgłasza, potem C i D równolegle → obie odpowiedzi 201, status `hidden`, 3 otwarte zgłoszenia od **trzech różnych** `reporter_user_id` (B, C, D), dokładnie 1 `auto_hide` | integracyjny (wyścig) |
| 5c | (po US-04) zgłoszenie C równolegle z `restore` moderatora → stan końcowy zgodny z jedną z dwóch kolejności serializacji, liczba otwartych zgłoszeń spójna ze statusem | integracyjny (`it.todo` do US-04) |
| 5d | Anonimowo (`anon` key, bez sesji) `rpc('report_style')` → błąd uprawnień | integracyjny (review r2 #5) |
| 6 | Po ukryciu: B (ponowienie) i nowy użytkownik → 404; status i liczba zgłoszeń bez zmian | integracyjny |
| 7 | Bezpośrednie `rpc('report_style')` jako B: `other` + `NULL`, `other` + 9 znaków, `other` + 501 → błąd, brak zgłoszeń, status bez zmian; 10 i 500 znaków → OK | integracyjny (granice) |
| 7b | `ReportInput` — te same granice | jednostkowy |
| 7c | Obie ścieżki (HTTP i bezpośrednie RPC): `"\t\t\t"` → NULL → `other` odrzucone; 10 × `😀` → OK; 9 × `😀` → odrzucone; `\n` w środku komentarza zachowany; po odrzuceniu brak zmian w zgłoszeniach, statusie i `moderation_actions` | integracyjny + jednostkowy (review r2 N2) |
| 7d | Migracja: styl z `is_reported=true` (fixture SQL przed migracją) → po migracji `active`, 0 zgłoszeń, 0 wpisów w dzienniku | integracyjny `migration.test.ts` (review r2 #3) |
| 8 | B zgłasza prywatny styl A → 404 | integracyjny (test uprawnień) |
| 9 | Schemat: kolumn `is_reported`, `reporter_user_id` brak; `GET /api/styles` jako B po zgłoszeniu → `reported_by_me=true`; jako C → `false`; jako M (który nie zgłaszał) → `false` | integracyjny |
| 9b | Biblioteka w UI: B po zgłoszeniu widzi „Zgłoszono” i nie widzi „Zgłoś”; A nie widzi „Zgłoś” przy własnym i systemowym stylu | E2E (review r2 #9) |
| 10 | Odpowiedź 201/200 nie zawiera liczby zgłoszeń | integracyjny |
| 11 | Jako A przez REST: `insert styles {…, moderation_status:'hidden'}` → błąd uprawnień; `update styles set moderation_status='active'` → błąd; zwykły insert/edycja nazwy → OK. `grants.test.ts`: `has_column_privilege('authenticated','public.styles','moderation_status','INSERT'/'UPDATE') = false` | integracyjny (test uprawnień) |
| 11b | B: bezpośredni `insert`/`update`/`delete` do `style_reports` przez REST → błąd; B nie widzi zgłoszenia C (select → 0 wierszy) | integracyjny (A↔B) |
| 12 | Ukryty styl: B przez `GET /api/styles` i bezpośredni REST nie widzi; A widzi z `moderation_status=hidden` | integracyjny |
| — | `transition()` — wszystkie komórki tabeli epiku | jednostkowy `src/lib/style-moderation.test.ts` |
| — | parytet tabela epiku ↔ `transition()` ↔ RPC | integracyjny `parity.test.ts` |
| — | `invalid_style_id`, `invalid_json`, 401 bez sesji | integracyjny (pełna ścieżka handlera) |

**CI:** testy integracyjne uruchamia istniejący workflow `.github/workflows/test.yaml`
(`npx supabase start` stosuje migracje i `seed.sql`, potem `npm test`). Warunek ukończenia US-02:
ten workflow jest zielony na PR (dziś ostatni przebieg na `main` jest czerwony — naprawa w osobnym zadaniu CI).

## 7. Ryzyka
- Nadużycie: 3 konta mogą ukryć dowolny styl. Akceptowalne w MVP — ukryty styl trafia do zakładki
  „Ukryte”, moderator przywraca. Później: limit zgłoszeń na konto/dobę.
- Ukryty styl użyty wcześniej w transformacji: `transformations.style_name` może zawierać UUID stylu
  (trigger `on_transformation_style_used`). Blokowanie nowych transformacji ukrytym stylem — poza zakresem MVP.
