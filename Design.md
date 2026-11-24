# Omnilister Design System (ODS) · v1.0

The visual language and component kit of Omnilister AI — an app where sellers turn
everyday product photos into listing-ready images.

|                          |                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Tokens (source of truth) | [`src/styles/design-tokens.css`](src/styles/design-tokens.css)                                                   |
| Tailwind mapping         | [`src/styles/global.css`](src/styles/global.css) (`@theme` → `*-ds-*` utilities)                                 |
| Components               | [`src/components/ui/`](src/components/ui)                                                                        |
| Living style guide       | `/design-system` in the running app ([`src/pages/design-system.astro`](src/pages/design-system.astro))           |
| Guard rails              | `npm run lint:design` (CI), contrast test [`src/styles/design-tokens.test.ts`](src/styles/design-tokens.test.ts) |

## 1. Principles

ODS is **inspired by the calm, editorial feel of document workspaces such as Notion** —
warm paper neutrals, quiet borders instead of heavy shadows, sober 8 / 12 px geometry,
colour used sparingly. The palette, names, components and patterns are Omnilister's own;
no third-party brand assets, fonts or copy are used.

1. **The photo is the hero.** Chrome stays neutral so product images carry the colour.
   Never tint, overlay or frame a product photo in a way that changes how it looks.
2. **Calm by default, colour with meaning.** Neutrals for structure; Omni Indigo only for
   actions, links and focus; status colours only for status.
3. **One obvious next step.** At most one primary button per view; everything else is
   secondary or ghost.
4. **Honest states.** Loading, empty, error, under review, hidden — every state has a
   visible, worded representation. Colour is never the only signal.
5. **Accessible is the baseline.** WCAG 2.2 AA contrast is tested in CI, keyboard focus is
   always visible, every control has a label.

## 2. Foundations

### 2.1 Colour

Two layers: **primitives** (`--dt-color-*`, the palette) and **semantic aliases** (what a
colour is _for_). Components use semantic tokens through the Tailwind utilities below.

#### Brand

| Token                                 | Utility            | Value                   | Use                                                   |
| ------------------------------------- | ------------------ | ----------------------- | ----------------------------------------------------- |
| `--dt-color-primary` — _Omni Indigo_  | `ds-primary`       | `oklch(0.50 0.16 262)`  | primary buttons, links, selected states, focus        |
| `--dt-color-primary-pressed`          | `ds-primary-hover` | `oklch(0.44 0.16 262)`  | hover / pressed                                       |
| `--dt-color-tint-lavender`            | `ds-primary-soft`  | `oklch(0.95 0.025 262)` | soft brand background (brand badge, selected row)     |
| `--dt-color-accent` — _Studio Amber_  | `ds-accent`        | `oklch(0.80 0.14 78)`   | highlights, score meters — **never as text on white** |
| `--dt-color-brand-navy` — _Night Ink_ | `ds-night`         | `oklch(0.22 0.035 262)` | app bar, dark bands; text on it: `ds-on-night`        |

#### Neutrals (warm paper)

| Token                        | Utility            | Use                                                        |
| ---------------------------- | ------------------ | ---------------------------------------------------------- |
| `--dt-color-canvas`          | `ds-canvas`        | cards, dialogs, inputs                                     |
| `--dt-color-surface`         | `ds-surface`       | page background, wells, hover                              |
| `--dt-color-surface-soft`    | `ds-surface-soft`  | subtle stripes                                             |
| `--dt-color-hairline`        | `ds-border`        | default 1 px borders, dividers                             |
| `--dt-color-hairline-strong` | `ds-border-strong` | input and secondary-button borders (3:1)                   |
| `--dt-color-ink`             | `ds-ink`           | headings, key numbers                                      |
| `--dt-color-charcoal`        | `ds-text`          | body text                                                  |
| `--dt-color-slate`           | `ds-muted`         | secondary text                                             |
| `--dt-color-steel`           | `ds-subtle`        | meta text, placeholders                                    |
| `--dt-color-muted`           | `ds-disabled`      | disabled text, decorative dividers (not for readable text) |

#### Status

| Meaning | Foreground   | Soft background   | Used for                                                           |
| ------- | ------------ | ----------------- | ------------------------------------------------------------------ |
| Success | `ds-success` | `ds-success-soft` | saved, restored, good score (≥ 7)                                  |
| Warning | `ds-warning` | `ds-warning-soft` | under review, reported, medium score (4–6.9)                       |
| Danger  | `ds-danger`  | `ds-danger-soft`  | errors, hidden by moderator, destructive actions, poor score (< 4) |
| Info    | `ds-info`    | `ds-info-soft`    | neutral notices, progress                                          |

Category hues (`--dt-color-brand-green/teal/orange/pink/purple-800`) and soft tints
(`ds-tint-sky/mint/peach/rose/yellow`) are decorative: chart series and category chips,
always next to a text label.

#### Contrast (measured, enforced by `design-tokens.test.ts`)

| Pair                                               | Ratio               | Requirement                 |
| -------------------------------------------------- | ------------------- | --------------------------- |
| `ds-ink` on canvas                                 | 18.1 : 1            | text 4.5                    |
| `ds-text` on canvas                                | 13.7 : 1            | text 4.5                    |
| `ds-muted` on canvas                               | 6.0 : 1             | text 4.5                    |
| `ds-subtle` on canvas / surface                    | 4.9 / 4.5 : 1       | text 4.5                    |
| `ds-primary` on canvas (links)                     | 6.2 : 1             | text 4.5                    |
| white on `ds-primary` / `ds-danger` / `ds-success` | 6.0 / 6.4 / 6.3 : 1 | text 4.5                    |
| white on `ds-night`                                | 16.8 : 1            | text 4.5                    |
| status text on its soft background                 | 5.6 – 5.8 : 1       | text 4.5                    |
| `ds-primary` on `ds-primary-soft`                  | 5.3 : 1             | text 4.5                    |
| `ds-border-strong` on canvas                       | 3.1 : 1             | UI boundary 3 (WCAG 1.4.11) |
| focus colour on canvas                             | 6.2 : 1             | focus 3 (WCAG 2.4.13)       |

### 2.2 Typography

Inter with the system stack as fallback (`--dt-font-family`); `--dt-font-mono` for prompts
and code. Default UI text is 14 px / 1.5; sentence case everywhere.

| Role                           | Size / line height | Weight    | Tailwind                                |
| ------------------------------ | ------------------ | --------- | --------------------------------------- |
| Display (landing hero only)    | 40 / 1.1           | 600       | `text-4xl font-semibold tracking-tight` |
| H1 — page title (one per page) | 30 / 1.2           | 600       | `text-3xl font-semibold tracking-tight` |
| H2 — section                   | 22 / 1.3           | 600       | `text-xl font-semibold`                 |
| H3 — card title                | 18 / 1.4           | 600       | `text-lg font-semibold`                 |
| Body                           | 16 / 1.55          | 400       | `text-base`                             |
| Body small — default UI        | 14 / 1.5           | 400 / 500 | `text-sm`                               |
| Caption, badges, meta          | 12 / 1.4           | 500       | `text-xs`                               |

Weights: 400 body, 500 labels and buttons, 600 headings. No other weights.

### 2.3 Spacing and layout

4 px grid: `--dt-space-xxs 4 · xs 8 · sm 12 · md 16 · lg 20 · xl 24 · xxl 32 · section 48 · hero 96`
(Tailwind `1 · 2 · 3 · 4 · 5 · 6 · 8 · 12 · 24`).

- Page container: max 1200 px (`max-w-5xl`/`max-w-6xl` for forms and lists), 24 px gutter (`px-6`).
- Page rhythm: header → 32 px → content; between sections 48 px; inside cards 16–24 px.
- Grids: 1 column on mobile, 2 at `sm` (640), 3 at `lg` (1024) for card lists; the editor
  uses a fixed sidebar (scores) + flexible image area.
- Breakpoints are Tailwind's defaults: `sm 640 · md 768 · lg 1024 · xl 1280`.

### 2.4 Radius

`--dt-radius-xs 4` chips · `sm 6` badges, tabs · `md 8` buttons, inputs · `lg 12` cards,
dialogs · `xl 16` large panels · `full` pills and avatars. Buttons are **not** pills.

### 2.5 Elevation

Borders first, shadows second.

| Level | Token / utility   | Use                                      |
| ----- | ----------------- | ---------------------------------------- |
| 0     | none              | page, flat wells                         |
| 1     | `shadow-ds-1`     | cards, primary buttons                   |
| 2     | `shadow-ds-2`     | hover on interactive cards, menus        |
| 3     | `shadow-ds-3`     | dialogs                                  |
| 4     | `shadow-ds-4`     | photo lightbox                           |
| focus | `shadow-ds-focus` | 3 px Omni Indigo ring on custom controls |

### 2.6 Motion

`--dt-motion-fast 120 ms` (hover, colour), `base 200 ms` (cards, panels), `slow 320 ms`
(dialogs); easing `--dt-motion-ease`. All durations drop to 0 with
`prefers-reduced-motion: reduce`. Motion never carries meaning on its own.

### 2.7 Layers

`--dt-z-header 10 · overlay 40 · dialog 50 · toast 60`.

### 2.8 Iconography and imagery

- Icons: [lucide-react](https://lucide.dev), 16 px in buttons and inputs, 20 px standalone,
  `currentColor`, 1.5–2 px stroke. Icon-only buttons need `aria-label`.
- Product photos: shown uncropped where the seller decides (`object-contain` in the editor,
  `object-cover` only in thumbnails), on `ds-surface` or, in the lightbox, `ds-ink/90`.
- Before / after comparisons always label both sides in text ("Oryginał", "Przed" / "Po"; scores "Ocena przed" / "Ocena po").

## 3. Components

All in `src/components/ui/`. Each lists purpose, variants, states and accessibility rules.

### Button — `button.tsx`

| Variant                  | Use                                                            |
| ------------------------ | -------------------------------------------------------------- |
| `primary`                | the single main action of a view (Zastosuj, Wyślij zgłoszenie) |
| `secondary`              | other actions (Anuluj, Pokaż kolejne)                          |
| `ghost`                  | toolbars, low-emphasis actions                                 |
| `danger` / `danger-soft` | destructive or moderation actions (Ukryj, Usuń)                |
| `success`                | positive moderation action (Przywróć)                          |
| `link`                   | inline navigation that looks like text                         |

Sizes `sm 32 px · md 36 px · lg 44 px · icon 36×36`. States: hover (darker fill or surface),
focus (ring), disabled (50 % opacity, no pointer events), loading (keep the width, swap the
label for "…" text, keep `disabled`). Touch targets ≥ 32 px; use `lg` on touch-first screens.

### Card — `card.tsx`

`tone="raised"` (white, border, `shadow-ds-1`) default; `flat` (surface well); `interactive`
(hover lift). Lists of entities use `as="article"` with `aria-label` = entity name.

### Badge — `badge.tsx`

Tones `neutral · brand · info · success · warning · danger · outline`. Always contains text.
Status mapping in this app:

| State                     | Badge                                         |
| ------------------------- | --------------------------------------------- |
| My style                  | `brand` "My style"                            |
| Preset / system style     | `neutral`                                     |
| Reported by me            | `warning` "Zgłoszono"                         |
| Under review (moderation) | `warning` "Do przeglądu"                      |
| Hidden by moderator       | `danger` "Ukryty przez moderatora" / "Ukryty" |
| Sales-ready score         | `success`                                     |

### Alert — `alert.tsx`

Tones `info · success · warning · danger`. `info`/`success` render `role="status"` (polite),
`warning`/`danger` render `role="alert"` (assertive). Put the message in plain words with
the next step ("Opisz tylko tło, światło i kadr.").

### Inputs — `field.tsx`

`Label`, `Input`, `Textarea`, `Select`, `FieldHint`, `FieldError`. Every control has a
visible `Label htmlFor`; errors set `aria-invalid` and render `FieldError` (`role="alert"`)
under the control; character counters sit right-aligned in `FieldHint`. Borders use
`ds-border-strong` (3:1), focus turns the border Omni Indigo with the focus ring.

### Dialog — `dialog.tsx`

Modal with `role="dialog"`, `aria-modal`, accessible name from `title`; Escape closes, the
first control gets focus. Footer: secondary "Anuluj" left of the primary action. Width
`sm 384 · md 448 · lg 672`.

### Tabs — `tabs.tsx`

Segmented control for switching views of the same list (`role="tablist"`, `tab`,
`aria-selected`). Selected tab = white pill with `shadow-ds-1`.

### Spinner, EmptyState — `feedback.tsx`

`Spinner` has `role="status"` and a label ("Wczytywanie"). `EmptyState` = dashed border
card with a title, one sentence and at most one action.

### PageHeader — `page-header.tsx`

Back link (← Obiekty), the page `h1`, an optional description and right-aligned actions.

### App-specific compositions

Editor (toolbar, image panels, score sidebar, status bar), photo gallery and uploader,
style library cards, moderation queue cards and decision dialog are built from the
components above and the tokens only — `npm run lint:design` checks every file.

## 4. Patterns

- **Page layout:** `min-h-screen bg-ds-surface` → container → `PageHeader` → content cards.
- **Forms:** one column, label above control, hint/error below, primary button last
  (full width on narrow screens). Validate on submit, keep the user's input on error.
- **Loading:** `Spinner` inline or a skeleton of the final layout; never a blank page.
- **Empty:** `EmptyState` with what is missing and how to add it.
- **Errors:** `Alert tone="danger"` near the cause; API codes map to Polish messages in
  `src/lib/transform-errors.ts` — internal logs are never shown.
- **Success feedback:** `Alert tone="success"` (role status) or an inline badge; no modal
  "OK" dialogs.
- **Destructive / moderation actions:** confirmation dialog with a note field when the
  decision needs justification (hide requires ≥ 5 characters).
- **Scores:** number + label + colour (good / medium / poor thresholds 7 and 4).

## 5. Content and voice

- UI language: Polish (some legacy English labels remain — see Known gaps). Sentence case,
  no exclamation marks, verbs on buttons ("Zapisz", "Zgłoś", "Przywróć").
- Say what happened and what to do next. Never expose technical errors or IDs except
  short author ids where the product needs them ("Autor: 1a2b3c4d").
- Numbers: Polish formatting (`Intl` with `pl-PL`), units with a space ("10 MB").

## 6. Accessibility checklist

- Contrast pairs above (tested), focus visible on every interactive element
  (`:focus-visible` outline globally, `shadow-ds-focus` on custom controls).
- Every input labelled; icon-only buttons have `aria-label`; one `h1` per page.
- Status conveyed by text + colour; live regions: `role="status"` for progress and
  success, `role="alert"` for errors.
- Dialogs trap attention (modal), close on Escape, return to the page on close.
- Motion respects `prefers-reduced-motion`.
- Prompts and user content are rendered as text, never HTML.

## 7. Governance

1. **Tokens first.** A new colour, size or shadow is added to `design-tokens.css` (and to
   this file), mapped in `global.css`, then used. Components never hard-code values.
2. **Guard in CI.** `npm run lint:design` (`scripts/check-design-system.mjs`) fails on
   default Tailwind palette colours, `text-white`/`bg-black`, hex/rgb colours and retired
   utilities in `src/**/*.{tsx,astro}`. A justified exception carries a `ds-allow` comment.
3. **Contrast in CI.** `src/styles/design-tokens.test.ts` recomputes every text/background
   pair from the token values (OKLCH → sRGB → WCAG ratio).
4. **Living style guide.** `/design-system` renders the tokens and every component with
   its variants; an E2E test keeps it working.
5. **Changes** to tokens or components are listed in `CHANGELOG.md` under "Design system";
   breaking renames bump the ODS minor version at the top of this file.

## 8. Known gaps

- Light theme only; no dark mode in v1 (the old "cosmic" dark screens were migrated).
- Some legacy UI labels are still English ("Sign in", "Style Library", "My style");
  they are kept until E2E tests and copy are updated together.
- No visual-regression snapshots yet; the style guide is checked by an E2E smoke test.
