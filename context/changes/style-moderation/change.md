---
id: style-moderation
title: E-01 Moderacja globalnej biblioteki stylów (rola moderatora)
status: specified
created: 2026-11-23
updated: 2026-11-23
type: epic
---

## Goal

Wprowadzić drugą rolę (`moderator`) i cykl życia stylu w globalnej bibliotece:
zgłoszenie przez użytkownika → przegląd → decyzja moderatora (ukryj / przywróć),
z automatycznym ukryciem po 3 niezależnych zgłoszeniach.

## Source

- GitHub: epik [#13](https://github.com/piotrbary/10x-Omnilister-AI/issues/13) · US-01 #14 · US-02 #15 · US-03 #16 · US-04 #17

- Epik i historyjki: [epic.md](./epic.md)
- Specyfikacje: [specs/](./specs/)
- Review specyfikacji (inny model niż autor): [reviews/](./reviews/)
- Projekt zaliczeniowy AI Tech Leaders — wymagania 1, 3, 4, 5, 9.

## Motivation (bug found while scoping)

`POST /api/styles/[styleId]/report` robi `UPDATE styles` klientem użytkownika,
a polityka RLS `styles update` dopuszcza tylko właściciela. Zgłoszenie cudzego
stylu aktualizuje 0 wierszy i mimo to zwraca `200 {ok:true}` — zgłoszenia
w praktyce nie istnieją. Epik zastępuje ten mechanizm.
