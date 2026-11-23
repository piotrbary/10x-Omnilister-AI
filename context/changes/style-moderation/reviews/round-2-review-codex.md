## Werdykt

| Spec | Werdykt | Uzasadnienie |
|---|---|---|
| US-01 | **APPROVE WITH CHANGES** | Model roli i blokada zapisu są poprawne, a spec wymaga doprecyzowania testów efektywnych uprawnień i awarii odczytu roli. |
| US-02 | **REQUEST CHANGES** | SQL i API różnie walidują to samo wejście, a odczyt zgłoszeń do biblioteki może zgubić oznaczenie „Zgłoszono”. |
| US-03 | **REQUEST CHANGES** | RPC ogranicza dostęp do danych, ale końcowa agregacja nie gwarantuje kolejności, a spec pomija skrót autora w karcie. |
| US-04 | **REQUEST CHANGES** | Dwie decyzje podjęte na podstawie tej samej pozycji kolejki mogą obie się powieść, a RPC rozróżnia cudzy prywatny styl `active` od nieistniejącego. |

## Uwagi

Ocena opiera się na wklejonych plikach. Lokalna konfiguracja Supabase wskazuje PostgreSQL **17**. Nie uruchamiałem migracji na 15 ani 17. W pokazanych fragmentach nie widzę błędu składni specyficznego dla PG15. Wskazane niżej problemy SQL dotyczą zachowania zapytań. Brakuje treści migracji `20260531000001_add_styles_report_columns.sql`, więc nie można potwierdzić, czy usunięcie starych kolumn wymaga dostosowania zależnych obiektów.

### Runda 1 — US-01

| # | Status | Uzasadnienie |
|---|---|---|
| 1 | ZAMKNIĘTA | Blokada zapisu profilu opiera się na grantach, a test ma sprawdzić uprawnienie niezależnie od RLS. |
| 2 | OTWARTA | `SECURITY INVOKER`, pusty `search_path` i zakres polityk są poprawione. Brakuje testu efektywnego `EXECUTE` jako `anon` i `authenticated`. |
| 3 | ZAMKNIĘTA | Odczyt cudzych zgłoszeń i prywatnych stylów przez szerokie polityki zastąpiono ograniczoną projekcją RPC. |
| 4 | OTWARTA | Kontrakt 503 i granice tras ustalono. Test z niedziałającym URL-em nie izoluje awarii odczytu roli po poprawnym uwierzytelnieniu. |
| 5 | ZAMKNIĘTA | Test rejestruje nowe konto, a test izolacji najpierw potwierdza istnienie danych widocznych dla A. |
| 6a | ODRZUCONA-ZASADNIE | Wspólny seed dla C, D i M jest proporcjonalny do potrzeb całego epiku. |
| 6b | ZAMKNIĘTA | Minimalna strona `/moderation` jest częścią US-01. |

### Runda 1 — US-02

| # | Status | Uzasadnienie |
|---|---|---|
| 1 | OTWARTA | `CHECK` blokuje `NULL` i za krótkie komentarze, lecz reguła długości nadal różni się między SQL i API. Test odrzucenia powinien objąć też dziennik. |
| 2 | ZAMKNIĘTA | Widoczność i ochrona `INSERT` oraz `UPDATE` wchodzą w tej samej migracji co status. |
| 3 | OTWARTA | Odrzucenie starych flag jest uzgodnione. Brakuje testu migracji stylu ze starą flagą do `active` bez zgłoszeń i wpisów audytowych. |
| 4 | ZAMKNIĘTA | RLS ogranicza odczyt zgłoszeń do własnych, również dla moderatora. Kolejka korzysta z osobnego RPC. |
| 5 | OTWARTA | SQL poprawiono. Nadal brakuje sprawdzenia efektywnego `EXECUTE` i bezpośredniej próby RPC jako `anon`. |
| 6 | ZAMKNIĘTA | Ukryty cudzy styl daje 404 także przy ponowieniu, a wadliwy UUID daje 400. |
| 7 | ZAMKNIĘTA | Predykat widoczności jest częścią zapytania blokującego. |
| 8 | OTWARTA | Dodano parytet i wyścigi zgłoszeń. Brakuje wyścigu zgłoszenie–decyzja po US-04 oraz jawnej asercji trzech różnych zgłaszających w teście równoległym. |
| 9 | OTWARTA | Kontrakt API i test schematu są opisane. Brakuje testu plakietki „Zgłoszono” i widoczności przycisku w bibliotece. |
| 10 | ZAMKNIĘTA | Dostarczony workflow startuje Supabase i uruchamia `npm test`. Zielony przebieg jest warunkiem ukończenia. |
| 11 | ZAMKNIĘTA | RPC i handler nie zwracają licznika zgłoszeń. |

### Runda 1 — US-03

| # | Status | Uzasadnienie |
|---|---|---|
| 1 | OTWARTA | Projekcja i test REST dla M pokrywają główny wyciek. Brakuje testu efektywnego `EXECUTE` dla RPC. |
| 2 | OTWARTA | Szeroki odczyt usunięto. Brakuje testu prywatnego stylu z kolejki, dostępnego dla M przez RPC i niedostępnego przez REST. |
| 3 | OTWARTA | Polityki używające helpera ograniczono do `authenticated`. Brakuje testu bezpośredniego anonimowego odczytu `styles` zgodnie z ustalonym kontraktem. |
| 4 | OTWARTA | SQL sortuje przed limitem i używa `LEFT JOIN`. Brakuje testu pozycji bez otwartych zgłoszeń, a końcowa agregacja może zgubić kolejność. |
| 5 | ZAMKNIĘTA | Fixture rozdziela przypadki 2/2/1 w `under_review` i 3 w `hidden`. |
| 6 | OTWARTA | Wykluczono presety i dodano testy renderowania promptu oraz pustej kolejki. UI nadal nie wymienia skrótu autora, a test payloadu pomija wartość `reports[].reason`. |
| 7 | ZAMKNIĘTA | Przyciski decyzji przeniesiono do US-04. |

### Runda 1 — US-04

| # | Status | Uzasadnienie |
|---|---|---|
| 1 | ZAMKNIĘTA | Granty z US-02 chronią oba rodzaje zapisu, a test obejmuje też zwykłe utworzenie i edycję. |
| 2 | OTWARTA | RPC odrzuca `NULL` i sprawdza granice, ale SQL i API nadal inaczej przycinają i liczą znaki. |
| 3 | OTWARTA | Nowe funkcje mają bezpieczny `search_path`, kwalifikowane relacje i jawne granty. Brakuje sprawdzenia efektywnego `EXECUTE`. |
| 4 | OTWARTA | Usunięto szeroki SELECT i dostęp do cudzych zgłoszeń. RPC decyzji nadal zdradza istnienie cudzego prywatnego stylu `active`. |
| 5 | OTWARTA | Kontrakt 409 uproszczono, a walidację wejścia opisano. Brakuje asercji pełnej odpowiedzi HTTP dla 400, 404 i 409. |
| 6 | ZAMKNIĘTA | Zaktualizowany epik wyklucza `active → hidden` decyzją moderatora. |
| 7 | OTWARTA | Dodano testy obu przywróceń, widoczności, plakietki i wyścigu `hide`–`hide`. Ten ostatni przepuści regresję dla równoległych `hide`–`restore`. |
| 8 | OTWARTA | Wpis przetrwa usunięcie stylu, lecz znika identyfikator pozwalający powiązać kilka decyzji dotyczących tego samego usuniętego stylu. |
| 9 | OTWARTA | Testy i fixture’y są doprecyzowane, a workflow integracyjny jest wskazany. Nie ma treści workflow E2E ani polecenia potwierdzającego uruchomienie scenariusza w CI. |
| 10 | ZAMKNIĘTA | Pole `from` usunięto z odpowiedzi 409. |

### Nowe problemy w v2

| # | Waga | Sekcja | Problem | Proponowana zmiana |
|---|---|---|---|---|
| N1 | minor | US-01 §0, §5 | „Połączenie serwisowe” nie określa, jak wykonać `has_column_privilege`. Klient Supabase z kluczem `service_role` nadal używa PostgREST, a konfiguracja nie wystawia `pg_catalog` jako schematu API. | Wskaż bezpośrednie połączenie SQL do lokalnej bazy w CI. Sprawdź `has_column_privilege` i `has_function_privilege` dla `anon` oraz `authenticated`. W teście 503 zasymuluj poprawne `auth.getUser()` i błąd dopiero przy odczycie profilu. Sprawdź 503 dla strony i API. |
| N2 | major | US-02 §2–4, US-04 §2 i §4 | Domyślne `btrim` usuwa zwykłe spacje, a JS `trim()` usuwa również m.in. tabulatory i nowe linie. PostgreSQL `char_length` i typowe limity długości Zod różnią się też dla znaków spoza BMP, np. emoji. Bezpośrednie RPC może przyjąć komentarz lub notatkę złożoną z tabulatorów, które API odrzuci. | Zdefiniuj ten sam zestaw przycinanych znaków i tę samą jednostkę długości w SQL oraz TS. Dodaj testy obu ścieżek z białymi znakami i emoji na granicach. W testach poprawnych wejść użyj osobnych fixture’ów i potwierdź zapis. |
| N3 | major | US-02 §4 | Osobne zapytanie o wszystkie otwarte zgłoszenia użytkownika podlega widocznemu w konfiguracji limitowi PostgREST `max_rows = 1000`. Po przekroczeniu go `reported_by_me` może mieć wartość `false` dla faktycznie zgłoszonego stylu. | Wyznacz `reported_by_me` w zapytaniu zwracającym style albo ogranicz odczyt zgłoszeń do ID zwracanej strony. Przetestuj oznaczenie przy liczbie własnych zgłoszeń przekraczającej limit. |
| N4 | major | US-03 §1 i §4 | Pierwsze `jsonb_agg` ma `ORDER BY`. Po rozpakowaniu tablicy drugie `jsonb_agg(e)` go traci. `WITH ORDINALITY` daje pozycję `i`, lecz sam nie ustanawia kolejności agregacji. | Zastosuj `jsonb_agg(e ORDER BY i)` przy filtrze `i <= c_limit`. W teście 101 pozycji sprawdź kolejność zwróconych ID i upewnij się, że pominięto pozycję o najniższym priorytecie. |
| N5 | major | US-04 §2 i §6 AC7 | `FOR UPDATE` szereguje decyzje, ale po `hide` ze stanu `under_review` następujące `restore` jest poprawne ze stanu `hidden`. Oba żądania mogą dać 200 i dwa wpisy audytowe, choć AC7 wymaga jednego sukcesu. Podobnie po przywróceniu i kolejnym zgłoszeniu styl może wrócić do tego samego statusu. | Przekaż z kolejki wersję pozycji i porównaj ją pod blokadą przed zapisem. Zwróć 409 przy nieaktualnej wersji. Przetestuj `hide`–`restore` w obu kolejnościach oraz powrót do tego samego statusu z nowszą wersją. |
| N6 | major | US-04 §2 i §4 | Po zawężeniu dostępu w US-03 moderator nie może odczytać cudzego prywatnego stylu `active`, ale `moderate_style` blokuje taki wiersz i zwraca `invalid_transition` (409). Nieistniejący UUID daje `style_not_found` (404). | Uwzględnij widoczność w zapytaniu blokującym. Dla cudzego prywatnego stylu spoza kolejki i nieistniejącego UUID zwracaj identyczną odpowiedź. Dodaj test bezpośredniego RPC i uzgodnij ten przypadek z obsługą nieaktualnej wersji pozycji. |
| N7 | major | US-04 §1 i §6 AC8 | Po `ON DELETE SET NULL` dwa usunięte style o tej samej nazwie i właścicielu stają się nierozróżnialne w dzienniku. Po usunięciu konta moderatora `actor_id` też staje się `NULL`, choć komentarz opisuje `NULL` jako decyzję systemu. | Zapisuj pierwotny identyfikator stylu w migawce bez FK. Ustal, czy audyt ma zachować również identyfikator usuniętego moderatora. Decyzję systemową rozpoznawaj po `action = 'auto_hide'`. |

Na MVP wystarczy jeden wspólny seed i testy parytetu oparte na tabeli przejść. Limit 100 warto jednak rozstrzygnąć dla zakładki „Ukryte”. Przy ponad 100 wpisach moderator nie może dotrzeć do dalszych pozycji bez zmiany statusu tych znajdujących się wyżej.

## Pytania do autora

- Czy moderator ma mieć dostęp do każdej ukrytej pozycji także po przekroczeniu limitu 100? Jeśli tak, US-03 potrzebuje sposobu dotarcia do kolejnych wyników.
- Czy decyzja ma dotyczyć wersji promptu obejrzanej przez moderatora? Autor może edytować prompt i zmieniać `is_public` w trakcie moderacji, więc od tej decyzji zależy, które zmiany mają unieważniać wersję pozycji.