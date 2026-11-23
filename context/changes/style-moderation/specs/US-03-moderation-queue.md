# Spec US-03: Kolejka moderacji

Epik: [../epic.md](../epic.md) · Historyjka: US-03 · Autor: Claude Opus (Anthropic) · Wersja: **v3**
(po 2 rundach review Codex, zob. [../reviews/US-03-review-codex.md](../reviews/US-03-review-codex.md),
[../reviews/RESOLUTION.md](../reviews/RESOLUTION.md))
Zależności: US-01, US-02.

## 1. Dostęp do danych — przez RPC, nie przez polityki

W v1 moderator dostawał politykę `SELECT` na wszystkie style i wszystkie zgłoszenia. To ujawniało
`reporter_user_id` i cudze prywatne style spoza moderacji (review #1, #2). W v2 **żadnych nowych polityk**
dla moderatora na `styles` ani `style_reports`. Kolejkę zwraca jedna funkcja, która sprawdza rolę
i zwraca tylko pola z `QueueItem`.

Migracja `20261123000003_moderation_queue.sql`:

```sql
CREATE OR REPLACE FUNCTION public.moderation_queue(p_status TEXT DEFAULT 'under_review', p_offset INT DEFAULT 0)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_items JSONB;
  c_limit CONSTANT INT := 100;
BEGIN
  IF NOT public.is_moderator() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('under_review', 'hidden') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;
  IF p_offset IS NULL OR p_offset < 0 THEN RAISE EXCEPTION 'invalid_offset' USING ERRCODE = '22023'; END IF;

  WITH agg AS (
    SELECT s.id, s.name, s.category, s.prompt, s.description, s.user_id, s.moderation_status,
           s.moderation_version, s.created_at,
           count(r.id)       AS open_reports,
           min(r.created_at) AS oldest_report_at,
           coalesce(jsonb_agg(jsonb_build_object(
               'reason', r.reason, 'comment', r.comment, 'created_at', r.created_at)
             ORDER BY r.created_at) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS reports
      FROM public.styles s
      LEFT JOIN public.style_reports r ON r.style_id = s.id AND r.status = 'open'
     WHERE s.moderation_status = p_status
       AND s.user_id IS NOT NULL            -- style systemowe nigdy nie są moderowane
     GROUP BY s.id
     ORDER BY open_reports DESC, oldest_report_at ASC NULLS LAST, s.created_at ASC, s.id ASC
     LIMIT c_limit + 1 OFFSET p_offset
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'name', name, 'category', category, 'prompt', prompt, 'description', description,
           'author_short_id', left(user_id::text, 8),
           'moderation_status', moderation_status, 'version', moderation_version,
           'open_reports', open_reports, 'oldest_report_at', oldest_report_at,
           'reports', reports)
         ORDER BY open_reports DESC, oldest_report_at ASC NULLS LAST, created_at ASC, id ASC), '[]'::jsonb)
    INTO v_items FROM agg;

  RETURN jsonb_build_object(
    'items',     (SELECT coalesce(jsonb_agg(e ORDER BY i), '[]'::jsonb)   -- review r2 N4
                    FROM (SELECT e, i FROM jsonb_array_elements(v_items) WITH ORDINALITY t(e, i)
                          WHERE i <= c_limit) x),
    'truncated', jsonb_array_length(v_items) > c_limit);
END;
$$;
REVOKE ALL ON FUNCTION public.moderation_queue(TEXT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderation_queue(TEXT, INT) TO authenticated;
```

- Agregacja, sortowanie i limit są w SQL, przed obcięciem (review #4). `LEFT JOIN` zostawia style
  z 0 otwartych zgłoszeń (`reports = []`, `oldest_report_at = null`).
- `author_short_id` jest zawsze stringiem, bo style systemowe są wykluczone (review #6).
- Moderator nadal **nie** widzi cudzych prywatnych stylów `active` (nie ma do nich polityki).
  Prywatny styl trafia do kolejki tylko wtedy, gdy był zgłoszony, czyli wcześniej był publiczny.

## 2. API `GET /api/moderation/queue`

- Middleware (`MODERATOR_ROUTES`) + w handlerze `if (!isModerator(locals))` → 403 (obrona w głąb).
- Query `status` (zod `enum(["under_review","hidden"])`, domyślnie `under_review`) → 400 `invalid_status`;
  `offset` (int ≥ 0, domyślnie 0) → 400 `invalid_offset`.
- `supabase.rpc("moderation_queue", { p_status, p_offset })`; `forbidden` → 403, inne → 500 `internal_error`.
- 200: `{ items: QueueItem[], next_offset: number | null }` (`offset + 100`, gdy `truncated`)
  + nagłówek `X-Truncated: true`. Moderator dotrze do każdej pozycji, także w „Ukrytych” > 100 (pytanie r2 nr 1).

```ts
type Reason = "hallucination" | "spam" | "offensive" | "prompt_injection" | "other";
type QueueItem = {
  id: string; name: string; category: "car" | "real-estate" | "item";
  prompt: string; description: string | null;
  author_short_id: string;
  moderation_status: "under_review" | "hidden";
  version: number;                  // moderation_version, przekazywany do decyzji (US-04 §2)
  open_reports: number; oldest_report_at: string | null;
  reports: { reason: Reason; comment: string | null; created_at: string }[];
};
```

## 3. UI `/moderation`

- `src/pages/moderation/index.astro` (zastępuje placeholder z US-01) + wyspa `src/components/moderation/ModerationQueue.tsx`.
- Zakładki „Do przeglądu” / „Ukryte”; karta: nazwa, kategoria, skrócone id autora („Autor: 1a2b3c4d”), plakietka statusu, licznik zgłoszeń,
  prompt w `<pre>` (zachowane białe znaki), lista powodów z polską etykietą i komentarzem.
- Tylko renderowanie tekstowe React (bez `dangerouslySetInnerHTML`; `set:html` blokuje ESLint).
- Pusty stan: „Brak stylów do przejrzenia”. Przy `next_offset` przycisk „Pokaż kolejne”.
- **Bez przycisków decyzji** — dochodzą w US-04 razem z działającym API (review #7).

## 4. Testy

Fixture: A tworzy style S1–S4 (`uniqueId`), zgłoszenia przez RPC jako B/C/D w kontrolowanej kolejności.

| AC | Test | Typ |
|---|---|---|
| 1 | `under_review`: S1 (2 zgł., najstarsze wcześniej), S2 (2 zgł., później), S3 (1 zgł.) → kolejność S1, S2, S3; S4 (3 zgł.) **nie** występuje | integracyjny `tests/integration/moderation/queue.test.ts` |
| 1b | `status=hidden` → tylko S4 | integracyjny |
| 1c | 101 stylów `under_review` (seed bezpośrednim SQL, `pg`) → 100 pozycji w oczekiwanej kolejności id, bez pozycji o najniższym priorytecie, `X-Truncated: true`, `next_offset=100`; `offset=100` → dokładnie ta brakująca pozycja; przy 100 → brak nagłówka, `next_offset=null` | integracyjny (granica, review r2 N4) |
| 1d | Styl `hidden` bez otwartych zgłoszeń (seed SQL) → `open_reports=0`, `oldest_report_at=null`, `reports=[]`, na końcu listy | integracyjny (review r2 #4) |
| 2 | Pozytywnie: pozycja S1 ma `name`, `category`, `prompt`, `author_short_id` = 8 znaków id A, `open_reports=2`, `version` (liczba), `reports[].reason` i `reports[].comment` równe fixture'om. Negatywnie: w JSON brak `user_id`, `reporter_user_id`, `@` | integracyjny |
| 2b | Jako M przez REST: `select * from style_reports` → tylko własne (0); `select styles where id = <prywatny active styl A>` → 0 wierszy | integracyjny (test uprawnień) |
| 2c | Styl A zgłoszony jako publiczny, potem A ustawia `is_public=false`: M widzi go w `moderation_queue`, ale nie przez REST `select styles` | integracyjny (review r2 #2) |
| 2d | Anonimowo przez REST: `select styles` → tylko publiczne, nie-`hidden` (dotychczasowy kontrakt); `rpc('moderation_queue')` → błąd uprawnień | integracyjny (review r2 #3) |
| 2e | Karta pokazuje „Autor: <8 znaków>” | E2E |
| 3 | A → 403; gość → 401; A `rpc('moderation_queue')` bezpośrednio → `forbidden` | integracyjny (test uprawnień) |
| 4 | Prompt `<img src=x onerror=alert(1)>` widoczny dosłownie jako tekst, w karcie nie ma elementu `img` | E2E Playwright (scenariusz epiku) |
| 5 | Pusta kolejka → „Brak stylów do przejrzenia” | E2E |

## 5. Poza zakresem
Paginacja, wyszukiwanie, przypisywanie zgłoszeń do konkretnego moderatora.
