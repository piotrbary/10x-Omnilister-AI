import { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/field";
import { Dialog } from "@/components/ui/dialog";
import { Tabs } from "@/components/ui/tabs";
import { EmptyState, Spinner } from "@/components/ui/feedback";

// Living style guide for the Omnilister Design System (Design.md). Every swatch and
// sample uses the real tokens and components, so this page shows what ships.

const COLOR_GROUPS: { title: string; tokens: [token: string, label: string][] }[] = [
  {
    title: "Brand",
    tokens: [
      ["--dt-color-primary", "Omni Indigo · ds-primary"],
      ["--dt-color-primary-pressed", "ds-primary-hover"],
      ["--dt-color-tint-lavender", "ds-primary-soft"],
      ["--dt-color-accent", "Studio Amber · ds-accent"],
      ["--dt-color-brand-navy", "Night Ink · ds-night"],
    ],
  },
  {
    title: "Neutrals",
    tokens: [
      ["--dt-color-canvas", "ds-canvas"],
      ["--dt-color-surface", "ds-surface"],
      ["--dt-color-hairline", "ds-border"],
      ["--dt-color-hairline-strong", "ds-border-strong"],
      ["--dt-color-steel", "ds-subtle"],
      ["--dt-color-slate", "ds-muted"],
      ["--dt-color-charcoal", "ds-text"],
      ["--dt-color-ink", "ds-ink"],
    ],
  },
  {
    title: "Status",
    tokens: [
      ["--dt-color-success", "ds-success"],
      ["--dt-color-success-soft", "ds-success-soft"],
      ["--dt-color-warning", "ds-warning"],
      ["--dt-color-warning-soft", "ds-warning-soft"],
      ["--dt-color-error", "ds-danger"],
      ["--dt-color-error-soft", "ds-danger-soft"],
    ],
  },
];

const TYPE_SCALE: [className: string, label: string][] = [
  ["text-3xl font-semibold tracking-tight", "H1 · 30/1.2 · 600"],
  ["text-xl font-semibold", "H2 · 22/1.3 · 600"],
  ["text-lg font-semibold", "H3 · 18/1.4 · 600"],
  ["text-base", "Body · 16/1.55"],
  ["text-sm", "Body small · 14/1.5 (default UI)"],
  ["text-xs font-medium", "Caption · 12/1.4"],
];

const BADGES: [BadgeTone, string][] = [
  ["neutral", "Preset"],
  ["brand", "My style"],
  ["info", "W toku"],
  ["success", "Gotowe do sprzedaży"],
  ["warning", "Zgłoszono"],
  ["danger", "Ukryty przez moderatora"],
  ["outline", "Szkic"],
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-12">
      <h2 id={id} className="text-ds-ink mb-4 text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function StyleGuide() {
  const [tab, setTab] = useState<"review" | "hidden">("review");
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div>
      <Section id="ds-colors" title="Kolory">
        {COLOR_GROUPS.map((group) => (
          <div key={group.title} className="mb-6">
            <h3 className="text-ds-muted mb-2 text-sm font-medium">{group.title}</h3>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {group.tokens.map(([token, label]) => (
                <li
                  key={token}
                  className="border-ds-border bg-ds-canvas overflow-hidden rounded-[var(--dt-radius-lg)] border"
                >
                  <div className="border-ds-border h-14 border-b" style={{ backgroundColor: `var(${token})` }} />
                  <div className="p-2">
                    <p className="text-ds-ink text-xs font-medium">{label}</p>
                    <p className="text-ds-subtle font-mono text-[11px]">{token}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Section>

      <Section id="ds-type" title="Typografia">
        <Card padding="lg" className="space-y-3">
          {TYPE_SCALE.map(([className, label]) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-4">
              <span className={`text-ds-ink ${className}`}>Zdjęcie gotowe do sprzedaży</span>
              <span className="text-ds-subtle text-xs">{label}</span>
            </div>
          ))}
        </Card>
      </Section>

      <Section id="ds-spacing" title="Odstępy, promienie, cienie">
        <Card padding="lg" className="space-y-6">
          <div className="flex flex-wrap items-end gap-3">
            {[4, 8, 12, 16, 20, 24, 32, 48].map((px) => (
              <div key={px} className="text-center">
                <div className="bg-ds-primary-soft mb-1" style={{ width: px, height: px }} />
                <span className="text-ds-subtle text-[11px]">{px}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-4">
            {["xs", "sm", "md", "lg", "xl", "full"].map((r) => (
              <div
                key={r}
                className="border-ds-border-strong bg-ds-surface flex size-16 items-center justify-center border text-xs"
                style={{ borderRadius: `var(--dt-radius-${r})` }}
              >
                {r}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-4">
            {["shadow-ds-1", "shadow-ds-2", "shadow-ds-3", "shadow-ds-4"].map((s) => (
              <div
                key={s}
                className={`bg-ds-canvas text-ds-muted flex h-16 w-28 items-center justify-center rounded-[var(--dt-radius-lg)] text-xs ${s}`}
              >
                {s}
              </div>
            ))}
          </div>
        </Card>
      </Section>

      <Section id="ds-buttons" title="Przyciski">
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Zastosuj</Button>
            <Button variant="secondary">Anuluj</Button>
            <Button variant="ghost">Więcej</Button>
            <Button variant="danger-soft">Ukryj</Button>
            <Button variant="danger">Usuń</Button>
            <Button variant="success">Przywróć</Button>
            <Button variant="link">Zobacz bibliotekę</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Mały</Button>
            <Button size="md">Średni</Button>
            <Button size="lg">Duży</Button>
            <Button size="icon" variant="secondary" aria-label="Szukaj">
              <Search />
            </Button>
            <Button disabled>Niedostępny</Button>
            <Button disabled>Zapisywanie…</Button>
          </div>
        </Card>
      </Section>

      <Section id="ds-badges" title="Plakietki i komunikaty">
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {BADGES.map(([tone, text]) => (
              <Badge key={tone} tone={tone}>
                {text}
              </Badge>
            ))}
          </div>
          <Alert tone="info">Transformacja w toku — wynik pojawi się za chwilę.</Alert>
          <Alert tone="success">Styl został przywrócony.</Alert>
          <Alert tone="warning" role="note">
            Ten styl jest w trakcie przeglądu.
          </Alert>
          <Alert tone="danger" role="note">
            Model zmienił sam produkt, więc odrzuciliśmy wynik.
          </Alert>
        </Card>
      </Section>

      <Section id="ds-forms" title="Formularze">
        <Card padding="lg" className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="ds-name">Nazwa stylu</Label>
            <Input id="ds-name" placeholder="np. Jasne studio" />
            <FieldHint>Widoczna w bibliotece.</FieldHint>
          </div>
          <div>
            <Label htmlFor="ds-category">Kategoria</Label>
            <Select id="ds-category" defaultValue="item">
              <option value="car">Samochód</option>
              <option value="real-estate">Nieruchomość</option>
              <option value="item">Przedmiot</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="ds-prompt">Opis tła i światła</Label>
            <Textarea id="ds-prompt" rows={3} defaultValue="Białe tło studyjne, miękkie cienie" />
            <FieldHint className="text-right">34/1000</FieldHint>
          </div>
          <div>
            <Label htmlFor="ds-note">Uzasadnienie</Label>
            <Input id="ds-note" aria-invalid="true" defaultValue="abc" aria-describedby="ds-note-error" />
            <FieldError id="ds-note-error" role="note">
              Podaj uzasadnienie (min. 5 znaków).
            </FieldError>
          </div>
          <div>
            <Label htmlFor="ds-disabled">Niedostępne pole</Label>
            <Input id="ds-disabled" disabled defaultValue="Tylko do odczytu" />
          </div>
        </Card>
      </Section>

      <Section id="ds-cards" title="Karty, zakładki, stany">
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <Card as="article" aria-label="Karta raised">
            <h3 className="text-ds-ink font-semibold">Raised</h3>
            <p className="text-ds-muted text-sm">Domyślna karta listy.</p>
          </Card>
          <Card tone="flat">
            <h3 className="text-ds-ink font-semibold">Flat</h3>
            <p className="text-ds-muted text-sm">Studnia / sekcja w karcie.</p>
          </Card>
          <Card tone="interactive">
            <h3 className="text-ds-ink font-semibold">Interactive</h3>
            <p className="text-ds-muted text-sm">Unosi się po najechaniu.</p>
          </Card>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-4">
          <Tabs
            label="Przykładowe zakładki"
            value={tab}
            options={[
              { value: "review", label: "Do przeglądu" },
              { value: "hidden", label: "Ukryte" },
            ]}
            onChange={setTab}
          />
          <Spinner />
          <Button
            variant="secondary"
            onClick={() => {
              setDialogOpen(true);
            }}
          >
            Otwórz okno dialogowe
          </Button>
        </div>
        <EmptyState
          title="Brak stylów do przejrzenia"
          description="Gdy ktoś zgłosi styl, pojawi się tutaj."
          action={<Button variant="secondary">Odśwież</Button>}
        />
      </Section>

      {dialogOpen && (
        <Dialog
          title="Przykładowe okno"
          description="Tytuł jest nazwą dostępną okna; Escape zamyka."
          onClose={() => {
            setDialogOpen(false);
          }}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setDialogOpen(false);
                }}
              >
                Anuluj
              </Button>
              <Button
                onClick={() => {
                  setDialogOpen(false);
                }}
              >
                Zapisz
              </Button>
            </>
          }
        >
          <Label htmlFor="ds-dialog-input">Notatka</Label>
          <Textarea id="ds-dialog-input" rows={3} />
        </Dialog>
      )}
    </div>
  );
}
