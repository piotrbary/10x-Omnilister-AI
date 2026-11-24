const GUARDRAILS = [
  "Nie usuwaj widocznych wad bez oznaczenia",
  "Zachowaj zgodność z rzeczywistym wyglądem",
  "Używaj stylu stosownego do kategorii",
  "Skonsultuj z kupującym przed publikacją",
];

export default function GuardrailBox() {
  return (
    <div className="border-ds-border bg-ds-surface mt-4 rounded-[var(--dt-radius-lg)] border p-3.5">
      <p className="text-ds-muted mb-2 text-xs font-semibold tracking-[0.05em] uppercase">
        Zasady rzetelnego ogłoszenia
      </p>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {GUARDRAILS.map((rule) => (
          <li key={rule} className="text-ds-text relative pl-3 text-xs">
            <span className="absolute left-0">·</span>
            {rule}
          </li>
        ))}
      </ul>
    </div>
  );
}
