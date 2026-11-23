# E-01: Moderacja globalnej biblioteki stylów

GitHub: epik #13 · historyjki #14, #15, #16, #17

## Problem

Globalna biblioteka stylów (S-04) pozwala każdemu opublikować prompt widoczny dla
wszystkich. Nie ma nikogo, kto mógłby usunąć styl szkodliwy (np. prompt każący
„dodać skórzane fotele”, czyli halucynację cech — łamie obietnicę produktu
„zero halucynacji”), spam albo próbę prompt injection. Obecny przycisk „Zgłoś”
nie działa dla cudzych stylów (patrz `change.md`).

## Dla kogo

- **Sprzedawca (rola `user`)** — chce korzystać z biblioteki bez trafiania na
  śmieciowe lub szkodliwe style i móc je zgłosić jednym kliknięciem.
- **Moderator (rola `moderator`)** — członek zespołu Omnilister, który przegląda
  zgłoszenia i podejmuje decyzję. Nie widzi prywatnych danych sprzedawców
  (obiektów, zdjęć, transformacji) — tylko style i zgłoszenia.

## Zakres MVP

- Rola `moderator` w `profiles`, nadawana wyłącznie poza aplikacją (SQL / service role).
- Zgłoszenie stylu z powodem; jedno aktywne zgłoszenie na użytkownika i styl.
- Statusy stylu: `active` → `under_review` → `hidden`, powrót do `active` decyzją moderatora.
- Automatyczne ukrycie po **3** niezależnych, nierozpatrzonych zgłoszeniach.
- Kolejka moderacji `/moderation` i decyzje ukryj / przywróć z notatką.
- Dziennik decyzji (`moderation_actions`) — kto, kiedy, z jakiego statusu na jaki.

## Świadomie poza zakresem

- UI do nadawania ról (robimy to SQL-em; jedna osoba-moderator wystarcza w MVP).
- Powiadomienia e-mail dla autora stylu o ukryciu.
- Odwołania od decyzji, blokowanie kont, moderacja obiektów i zdjęć.
- Automatyczna (AI) klasyfikacja zgłoszeń.
- Zgłaszanie stylów systemowych (`user_id IS NULL`) — są kuratorowane przez zespół.
- Blokowanie transformacji ukrytym stylem już skopiowanym przez klienta
  (transformacje przechowują prompt, nie `style_id`).

## Maszyna stanów stylu

```
            report (1. zgłoszenie)            report (3. otwarte zgłoszenie)
  active ─────────────────────────▶ under_review ─────────────────────────▶ hidden
    ▲                                  │   │                                  │
    │          moderator: restore      │   │ moderator: hide                  │
    └──────────────────────────────────┘   └─────────────────────────────────▶│
    ▲                                                                         │
    └──────────────────────────── moderator: restore ─────────────────────────┘
```

Tabela przejść (n = liczba otwartych zgłoszeń **przed** zdarzeniem):

| Z \ zdarzenie | `report` (nowy zgłaszający) | `report` (ponowienie) | `moderator.hide` | `moderator.restore` |
|---|---|---|---|---|
| `active` (n=0) | → `under_review` (n=1) | — (niemożliwe) | ✗ 409 | ✗ 409 |
| `under_review` (n=1) | zostaje (n=2) | 200, bez zmian | → `hidden` | → `active` |
| `under_review` (n=2) | → `hidden` (n=3, `auto_hide`) | 200, bez zmian | → `hidden` | → `active` |
| `hidden` | ✗ 404 (styl niewidoczny) | ✗ 404 | ✗ 409 | → `active` |

- `restore` oznacza wszystkie otwarte zgłoszenia jako `resolved` — licznik startuje od zera.
- Moderator nie ukrywa stylów `active` bez zgłoszeń ani stylów systemowych (review Codex, US-04 #6
  i pytanie 1): decyzje dotyczą wyłącznie pozycji z kolejki. Chcąc ukryć styl `active`, moderator
  może go zgłosić jak każdy użytkownik.
- Ukryty publiczny styl jest dla zwykłych użytkowników nie do odróżnienia od nieistniejącego (404),
  żeby kod odpowiedzi nie zdradzał istnienia wiersza.

---

## Historyjki

### US-01: Rola moderatora (#14)

**Jako** właściciel produktu **chcę** nadać wybranej osobie rolę moderatora,
**aby** mogła zarządzać biblioteką stylów bez dostępu do danych sprzedawców.

Kryteria akceptacji:
1. **Given** nowy użytkownik się rejestruje **then** ma rolę `user`.
2. **Given** zalogowany `user` **when** próbuje zmienić swoją rolę przez REST API Supabase
   (`update profiles set role='moderator'`) **then** operacja nie zmienia roli.
3. **Given** zalogowany `user` **when** wchodzi na `/moderation` **then** dostaje 403
   (strona) / 403 JSON (API `/api/moderation/*`).
4. **Given** niezalogowany gość **when** wchodzi na `/moderation` **then** jest przekierowany do `/auth/signin`.
5. **Given** moderator **when** odpytuje `objects`, `photos`, `transformations`
   innego użytkownika **then** nie widzi żadnych wierszy (RLS bez zmian).
6. Rola jest dostępna w `context.locals.role` (middleware), a nawigacja pokazuje
   link „Moderacja” tylko moderatorowi.

Spec: [specs/US-01-moderator-role.md](./specs/US-01-moderator-role.md)

### US-02: Zgłoszenie stylu (#15)

**Jako** sprzedawca **chcę** zgłosić cudzy publiczny styl z powodem,
**aby** szkodliwe style znikały z biblioteki.

Kryteria akceptacji:
1. **Given** publiczny styl innego użytkownika w statusie `active` **when** zgłaszam go z powodem
   (`hallucination` | `spam` | `offensive` | `prompt_injection` | `other`) **then** dostaję 201,
   a styl przechodzi w `under_review`.
2. **Given** już zgłosiłem ten styl (zgłoszenie aktywne) **when** zgłaszam ponownie **then** dostaję 200
   bez nowego zgłoszenia (idempotentnie).
3. **Given** mój własny styl **when** go zgłaszam **then** 400 `cannot_report_own_style`.
4. **Given** styl systemowy **when** go zgłaszam **then** 400 `cannot_report_system_style`.
5. **Given** styl `under_review` z 2 aktywnymi zgłoszeniami **when** 3. inny użytkownik zgłasza
   **then** styl przechodzi w `hidden`, a w `moderation_actions` powstaje wpis `auto_hide` (actor = NULL).
6. **Given** styl `hidden` **when** ktoś (nie autor) go zgłasza — także ponownie **then** 404 `style_not_found`.
7. **Given** powód `other` **then** komentarz (10–500 znaków po przycięciu spacji) jest wymagany; dla pozostałych
   opcjonalny (≤ 500). Reguła obowiązuje także przy bezpośrednim wywołaniu RPC (baza ją egzekwuje).
8. **Given** styl prywatny innego użytkownika **when** go zgłaszam **then** 404 (istnienie ukryte).
9. Stary mechanizm `styles.is_reported` / `reporter_user_id` jest usunięty (stare flagi odrzucamy —
   były zapisywalne przez autora, więc niewiarygodne), a UI biblioteki pokazuje „Zgłoszono” dla stylów,
   które zgłosiłem.
10. Odpowiedź na zgłoszenie nie zdradza liczby zgłoszeń innych osób.
11. Nikt poza RPC nie ustawia `moderation_status` — ani przy `INSERT`, ani przy `UPDATE` (uprawnienia kolumnowe).
12. Styl `hidden` widzą tylko autor (z plakietką) — reszta użytkowników go nie widzi od pierwszego wdrożenia US-02.

Spec: [specs/US-02-report-style.md](./specs/US-02-report-style.md)

### US-03: Kolejka moderacji (#16)

**Jako** moderator **chcę** widzieć listę stylów do przejrzenia z powodami zgłoszeń,
**aby** szybko podejmować decyzje.

Kryteria akceptacji:
1. **Given** moderator **when** otwiera `/moderation` **then** widzi style w statusie `under_review`
   i `hidden` (filtr, domyślnie `under_review`), posortowane po liczbie aktywnych zgłoszeń malejąco,
   potem po dacie najstarszego zgłoszenia rosnąco.
2. Każda pozycja pokazuje: nazwę, kategorię, pełny prompt, autora (tylko skrócone id, bez e-maila),
   liczbę otwartych zgłoszeń i listę powodów z komentarzami. Tożsamość zgłaszających jest niedostępna
   dla moderatora także przez bezpośrednie REST Supabase.
3. **Given** `user` **when** wywołuje `GET /api/moderation/queue` **then** 403.
4. Prompt stylu jest renderowany jako tekst (bez interpretacji HTML/Markdown).
5. Pusta kolejka pokazuje komunikat „Brak stylów do przejrzenia”.
6. Moderator nie widzi cudzych prywatnych stylów, które nie trafiły do moderacji.

Spec: [specs/US-03-moderation-queue.md](./specs/US-03-moderation-queue.md)

### US-04: Decyzja moderatora (#17)

**Jako** moderator **chcę** ukryć albo przywrócić styl z notatką,
**aby** biblioteka była czysta, a decyzje — prześledzalne.

Kryteria akceptacji:
1. **Given** styl `under_review` **when** moderator wybiera „Ukryj” z notatką
   (5–1000 znaków po przycięciu) **then** status = `hidden`, powstaje wpis w `moderation_actions`.
   Reguła notatki obowiązuje też przy bezpośrednim RPC.
2. **Given** styl `under_review` lub `hidden` **when** moderator wybiera „Przywróć” **then**
   status = `active`, aktywne zgłoszenia → `resolved`, wpis w `moderation_actions`.
3. Przejście niedozwolone tabelą stanów → 409 `invalid_transition` i brak zmian w bazie.
4. **Given** `user` (także autor stylu) **when** wywołuje `POST /api/moderation/styles/{id}/decision`
   **then** 403 i brak zmian.
5. **Given** styl `hidden` **then** autor widzi go w bibliotece z plakietką „Ukryty przez moderatora”,
   moderator — w zakładce „Ukryte” kolejki, a pozostali użytkownicy go nie widzą.
6. Autor nie może sam zmienić `moderation_status` (np. przez `PATCH` REST Supabase).
7. Dwie równoległe decyzje o tym samym stylu: jedna 200, druga 409, dokładnie jeden wpis w dzienniku.
8. Wpisy dziennika zostają po usunięciu stylu przez autora.

Spec: [specs/US-04-moderation-decision.md](./specs/US-04-moderation-decision.md)

---

## Definition of Done (dla każdej historyjki)

- Migracja SQL + regenerowane `src/types/database.generated.ts`.
- Testy jednostkowe reguł (`src/lib/style-moderation.test.ts`) i integracyjne na prawdziwym
  Supabase (`tests/integration/moderation/*`), w tym testy uprawnień A↔B i user↔moderator.
- CI zielone na PR; review PR przed merge'em.
- Kryteria akceptacji odhaczone w opisie PR.
