import type { ObjectCategory } from "@/lib/config";
import { Select } from "@/components/ui/field";

interface CategorySelectorProps {
  value: ObjectCategory;
  onChange: (c: ObjectCategory) => void;
}

const CATEGORY_OPTIONS: { value: ObjectCategory; label: string }[] = [
  { value: "car", label: "Samochód" },
  { value: "real-estate", label: "Nieruchomość" },
  { value: "item", label: "Przedmiot" },
];

export default function CategorySelector({ value, onChange }: CategorySelectorProps) {
  return (
    <div className="mb-4">
      <label className="text-ds-muted mb-1.5 block text-xs font-medium">Kategoria obiektu</label>
      <Select
        value={value}
        onChange={(e) => {
          onChange(e.target.value as ObjectCategory);
        }}
        className="cursor-pointer"
      >
        {CATEGORY_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
