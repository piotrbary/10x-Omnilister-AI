# Spec US-04: Decyzja moderatora

Epik: [../epic.md](../epic.md) · Historyjka: US-04 · Autor: Claude Opus (Anthropic) · Wersja: **v3**
(po 2 rundach review Codex, zob. [../reviews/US-04-review-codex.md](../reviews/US-04-review-codex.md),
[../reviews/RESOLUTION.md](../reviews/RESOLUTION.md))
Zależności: US-01, US-02, US-03.
**Kandydat na PR wykonany samodzielnie przez agenta** (wymaganie 7): spec jest kompletny,
agent realizuje go bez dopytywania.

## 1. Dziennik decyzji `moderation_actions`

Tabelę tworzy migracja US-02 (potrzebna już do `auto_hide`). Definicja:

```sql
CREATE TABLE public.moderation_actions (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Bez FK: id stylu, autora i moderatora to migawki. Historia przetrwa usunięcie stylu lub konta
  -- i nadal da się powiązać decyzje o tym samym stylu (review #8, r2 N7).
  style_id       UUID        NOT NULL,
  style_name     TEXT        NOT NULL,
  style_owner_id UUID,
  actor_id       UUID,                      -- NULL tylko dla action = 'auto_hide' (CHECK niżej)
  style_version  INT         NOT NULL,      -- moderation_version w chwili decyzji
  action         TEXT        NOT NULL CHECK (action IN ('auto_hide','hide','restore')),
  from_status    TEXT        NOT NULL,
  to_status      TEXT        NOT NULL,
  note           TEXT        CHECK (note IS NULL OR char_length(note) <= 1000),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT moderation_actions_actor CHECK ((action = 'auto_hide') = (actor_id IS NULL))
);
CREATE INDEX idx_moderation_actions_style ON public.moderation_actions (style_id, created_at);
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.moderation_actions FROM anon, authenticated;
CREATE POLICY "moderation_actions select" ON public.moderation_actions FOR SELECT TO authenticated
  USING (public.is_moderator());
```

Retencja: wpisy przechowujemy bezterminowo w MVP (odpowiedź na pytanie 2 z review).
Decyzję systemową rozpoznajemy po `action = 'auto_hide'`, a nie po `actor_id IS NULL`.
`report_style` (US-02 §3) przy `auto_hide` zapisuje też `style_version = v_style.moderation_version`.

### 1a. Wersja pozycji (optimistic locking, review r2 N5 i pytanie 2)

Kolumnę `styles.moderation_version` (bez grantu dla `authenticated`) dodaje migracja US-02, razem z tym triggerem:

```sql
CREATE OR REPLACE FUNCTION public.bump_moderation_version()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF (NEW.name, NEW.prompt, NEW.description, NEW.is_public, NEW.moderation_status)
     IS DISTINCT FROM (OLD.name, OLD.prompt, OLD.description, OLD.is_public, OLD.moderation_status) THEN
    NEW.moderation_version := OLD.moderation_version + 1;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER styles_bump_moderation_version
  BEFORE UPDATE ON public.styles
  FOR EACH ROW EXECUTE FUNCTION public.bump_moderation_version();
```

Decyzja dotyczy więc dokładnie tej wersji promptu, statusu i zestawu zgłoszeń, którą moderator
widział (nowe zgłoszenie bez zmiany statusu podbija wersję jawnie, US-02 §3). Jeśli autor edytuje
prompt w trakcie przeglądu, decyzja przestaje być ważna i API zwraca 409 `stale_version`.

## 2. RPC `moderate_style`

Migracja `20261123000004_moderate_style.sql`:

```sql
CREATE OR REPLACE FUNCTION public.moderate_style(
  p_style_id UUID, p_action TEXT, p_expected_version INT, p_note TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_style public.styles%ROWTYPE;
  v_note  TEXT := public.norm_text(p_note);   -- ta sama normalizacja co w TS (US-01 §0)
  v_to    TEXT;
BEGIN
  IF NOT public.is_moderator() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  -- Jawna obsługa NULL (review #2): NULL NOT IN (...) daje NULL, nie TRUE.
  IF p_action IS NULL OR p_action NOT IN ('hide', 'restore') THEN
    RAISE EXCEPTION 'invalid_action' USING ERRCODE = '22023';
  END IF;
  IF p_action = 'hide' AND (v_note IS NULL OR char_length(v_note) NOT BETWEEN 5 AND 1000) THEN
    RAISE EXCEPTION 'invalid_note' USING ERRCODE = '22023';
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 1000 THEN
    RAISE EXCEPTION 'invalid_note' USING ERRCODE = '22023';
  END IF;
  IF p_expected_version IS NULL THEN RAISE EXCEPTION 'invalid_input' USING ERRCODE = '22023'; END IF;

  -- Widoczność moderatora w zapytaniu blokującym (review r2 N6): style nie-systemowe, publiczne
  -- albo objęte moderacją. Cudzy prywatny 'active' wygląda jak nieistniejący (404).
  SELECT * INTO v_style FROM public.styles s
   WHERE s.id = p_style_id AND s.user_id IS NOT NULL
     AND (s.is_public OR s.moderation_status <> 'active')
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'style_not_found' USING ERRCODE = 'P0002'; END IF;
  -- Pod blokadą: pozycja musi być tą, którą moderator oglądał (wyklucza np. hide→restore w ciemno).
  IF v_style.moderation_version <> p_expected_version THEN
    RAISE EXCEPTION 'stale_version' USING ERRCODE = '40001';
  END IF;

  v_to := CASE
    WHEN p_action = 'hide'    AND v_style.moderation_status = 'under_review'           THEN 'hidden'
    WHEN p_action = 'restore' AND v_style.moderation_status IN ('under_review','hidden') THEN 'active'
  END;
  IF v_to IS NULL THEN RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '55000'; END IF;

  UPDATE public.styles SET moderation_status = v_to WHERE id = p_style_id;

  IF p_action = 'restore' THEN
    UPDATE public.style_reports SET status = 'resolved', resolved_at = NOW()
     WHERE style_id = p_style_id AND status = 'open';
  END IF;

  INSERT INTO public.moderation_actions
    (style_id, style_name, style_owner_id, actor_id, style_version, action, from_status, to_status, note)
  VALUES (p_style_id, v_style.name, v_style.user_id, auth.uid(), v_style.moderation_version, p_action,
          v_style.moderation_status, v_to, v_note);

  RETURN jsonb_build_object('from', v_style.moderation_status, 'to', v_to);
END;
$$;
REVOKE ALL ON FUNCTION public.moderate_style(UUID, TEXT, INT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderate_style(UUID, TEXT, INT, TEXT) TO authenticated;
```

- Ochrona `moderation_status` przed autorem to uprawnienia kolumnowe z US-02 §2, obejmujące `INSERT`
  i `UPDATE`. Trigger z GUC z v1 został usunięty (review #1, #3).
- Wyścig dwóch decyzji (dowolna para `hide`/`restore`): `FOR UPDATE` je szereguje, a pierwsza podbija
  `moderation_version` (trigger), więc druga dostaje `stale_version` → 409, nawet jeśli przejście byłoby
  dozwolone z nowego stanu.

## 3. Widoczność ukrytych stylów

Polityka `styles select` jest już w US-02 §2. Moderator widzi ukryte style w zakładce „Ukryte”
kolejki (RPC z US-03), a nie w bibliotece. Autor widzi swój ukryty styl z plakietką (US-02 §5).
Zmiana `is_public` przez autora nie zdejmuje ukrycia, bo `moderation_status` jest dla niego
niezapisywalny.

## 4. API `POST /api/moderation/styles/[styleId]/decision`

- `styleId` → `z.string().uuid()` → 400 `invalid_style_id`; niepoprawny JSON → 400 `invalid_json`.
- Body (zod z `normText` i `cpLength` z `src/lib/text.ts`): `{ action: "hide" | "restore", version: int ≥ 0, note?: string }`;
  `hide` ⇒ `note` 5–1000, `restore` ⇒ `note` 0–1000 → 400 `invalid_input`.
- `if (!isModerator(locals))` → 403 (oprócz middleware).
- Mapowanie błędów RPC:

| Błąd | HTTP | Body |
|---|---|---|
| `forbidden` | 403 | `{error:"forbidden"}` |
| `style_not_found` | 404 | `{error:"style_not_found"}` |
| `invalid_transition` | 409 | `{error:"invalid_transition"}` (bez `from`, review #5/#10) |
| `stale_version` | 409 | `{error:"stale_version"}` |
| `invalid_action` / `invalid_note` / `invalid_input` | 400 | `{error:"invalid_input"}` |
| inne | 500 | `{error:"internal_error"}` |
| sukces | 200 | `{from, to}` |

## 5. UI

- `ModerationQueue.tsx`: przyciski „Ukryj” (zakładka „Do przeglądu”) i „Przywróć” (obie zakładki),
  widoczność liczona przez `transition()` z `src/lib/style-moderation.ts`.
- Dialog z polem notatki (wymagane przy „Ukryj”, licznik znaków). Po sukcesie pozycja znika z zakładki.
  Wysyła `version` z pozycji kolejki. Po 409 lista się odświeża i pojawia się toast „Pozycja zmieniła się w międzyczasie”.
- Ukrycie stylu `active`: poza zakresem (epik, tabela przejść). Moderator może go zgłosić.

## 6. Testy

Przed każdym testem 403/409/400 zapisujemy migawkę (status stylu, liczba otwartych zgłoszeń, liczba
wpisów w dzienniku) i po żądaniu porównujemy ją z bazą (klient serwisowy).

| AC | Test | Typ |
|---|---|---|
| 1 | M ukrywa `under_review` (notatka 5 znaków) → `hidden`; wpis `hide`, `actor_id=M`, `from=under_review`, migawka nazwy | integracyjny `tests/integration/moderation/decision.test.ts` |
| 2a | M przywraca `under_review` (1 zgł.) → `active`, 0 otwartych zgłoszeń, wpis `restore` | integracyjny |
| 2b | M przywraca `hidden` (3 zgł.) → `active`, zgłoszenia `resolved`; B może zgłosić ponownie (201) | integracyjny |
| 3 | `restore` na `active` → 409; `hide` na `hidden` → 409; `hide` na `active` → 409; migawka bez zmian | integracyjny |
| 3b | Bezpośrednie `rpc('moderate_style')` jako M: `action=NULL`, `version=NULL`, `hide` z `note`: `NULL` / 5 tabulatorów / 4 znaki / 1001 znaków / 4 emoji → błąd, migawka bez zmian; 5 emoji → OK; styl systemowy → `style_not_found` | integracyjny (granice, review r2 N2) |
| 3c | Cudzy prywatny styl `active` i losowy UUID → identyczna odpowiedź 404 `{error:"style_not_found"}` (HTTP i RPC) | integracyjny (review r2 N6) |
| 3d | Pełne ciała odpowiedzi (`toEqual`, nie tylko status): 400 `invalid_input`, 400 `invalid_style_id`, 404, 409 `invalid_transition`, 409 `stale_version` | integracyjny (review r2 #5) |
| 3e | Autor edytuje prompt po pobraniu kolejki przez M → decyzja M ze starą wersją → 409 `stale_version` | integracyjny |
| 3f | Anonimowo `rpc('moderate_style')` → błąd uprawnień; `has_function_privilege` w `grants.test.ts` | integracyjny |
| 4 | A (autor) i B → endpoint 403; A → `rpc('moderate_style')` → `forbidden`; migawka bez zmian | integracyjny (test uprawnień) |
| 5 | Po ukryciu: B nie widzi stylu przez `GET /api/styles` **ani przez REST**; A widzi z `moderation_status=hidden`; M widzi go w `moderation_queue('hidden')` | integracyjny |
| 5b | Plakietka „Ukryty przez moderatora” u A | E2E |
| 6 | A przez REST: `update styles set moderation_status='active'` → błąd uprawnień; `insert` z `moderation_status` → błąd | integracyjny (z US-02 AC11, tu jako regresja) |
| 7 | Równolegle z tą samą `version`: `hide`+`hide`, `hide`+`restore`, `restore`+`hide` → w każdej parze jedno 200 i jedno 409, dokładnie 1 nowy wpis w dzienniku | integracyjny (wyścig, review r2 N5) |
| 7b | Powrót do tego samego statusu: `restore` → nowe zgłoszenie (znów `under_review`) → decyzja ze starą wersją → 409 `stale_version` | integracyjny |
| 8 | A usuwa swój styl po dwóch decyzjach → oba wpisy istnieją z tym samym `style_id` i zachowanym `style_name`; usunięcie konta M nie zmienia `actor_id` | integracyjny (review r2 N7) |
| — | Parytet: komórki `hide`/`restore` z `parity.test.ts` (US-02) zmieniamy z `it.todo` na `it` | integracyjny |
| E2E | B, C, D zgłaszają styl A z promptem `<img src=x onerror=alert(1)>` (przez API w `beforeAll`) → M loguje się, widzi link „Moderacja”, w „Ukryte” prompt jest widoczny dosłownie → „Przywróć” z notatką → B w bibliotece widzi styl; A nie widzi linku „Moderacja” | Playwright `e2e/moderation.spec.ts` (skill `/10x-e2e`, reguły z `CLAUDE.md`) |

## 7. Wskazówki dla agenta implementującego

- Kolejność: migracja → `npx supabase db reset` → `npx supabase gen types typescript --local > src/types/database.generated.ts`
  → testy integracyjne (czerwone) → RPC i API → UI → E2E.
- Nie edytuj zastosowanych migracji, dodawaj tylko nowe pliki.
- W opisie PR odhacz każde AC i podaj nazwę testu, który je pokrywa.
- Gotowe, gdy workflow `Tests` (`.github/workflows/test.yaml`) i workflow E2E są zielone na PR.
  Workflow E2E (`.github/workflows/e2e.yml`: `supabase start` → `npm run build` →
  `npx playwright install --with-deps chromium` → `npx playwright test`) dodaje zadanie CI epiku
  przed tym PR-em. Jeśli go nie ma, agent zatrzymuje się i zgłasza brak zależności (review r2 #9).
