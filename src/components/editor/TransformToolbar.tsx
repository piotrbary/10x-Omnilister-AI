import { forwardRef, useImperativeHandle, useState } from "react";
import { BookmarkCheck } from "lucide-react";
import { PRESET_STYLES } from "@/lib/transformation-styles";
import { TRANSFORMATION_MODELS } from "@/lib/config";
import type { ObjectCategory } from "@/lib/config";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";

const CATEGORY_OPTIONS: { value: ObjectCategory; label: string }[] = [
  { value: "car", label: "Samochód" },
  { value: "real-estate", label: "Nieruchomość" },
  { value: "item", label: "Przedmiot" },
];

export interface ToolbarHandle {
  applyPrompt: (text: string) => void;
  getCurrentPrompt: () => string;
}

interface TransformToolbarProps {
  category: ObjectCategory;
  objectName: string;
  selectedStyleKey: string | null;
  onStyleSelect: (key: string) => void;
  onCategoryChange: (c: ObjectCategory) => void;
  onTransform: (styleKey: string, customPrompt?: string) => void;
  isTransforming: boolean;
  isSaveable: boolean;
  onSave: () => void;
  selectedModel: string;
  onModelChange: (model: string) => void;
  onOpenPrompts: () => void;
}

const TransformToolbar = forwardRef<ToolbarHandle, TransformToolbarProps>(function TransformToolbar(
  {
    category,
    objectName,
    selectedStyleKey,
    onStyleSelect,
    onCategoryChange,
    onTransform,
    isTransforming,
    isSaveable,
    onSave,
    selectedModel,
    onModelChange,
    onOpenPrompts,
  },
  ref,
) {
  const [showInstructions, setShowInstructions] = useState(false);
  const [instructions, setInstructions] = useState("");

  useImperativeHandle(ref, () => ({
    applyPrompt(text: string) {
      setInstructions(text);
      setShowInstructions(true);
    },
    getCurrentPrompt() {
      return instructions;
    },
  }));

  const presets = PRESET_STYLES[category];
  const selectedPreset = presets.find((p) => p.key === selectedStyleKey) ?? null;

  function handlePresetClick(key: string, basePrompt: string) {
    onStyleSelect(key);
    if (!showInstructions) setInstructions(basePrompt);
  }

  function handleTransform() {
    if (!selectedPreset || isTransforming) return;
    onTransform(selectedPreset.key, instructions !== selectedPreset.basePrompt ? instructions : undefined);
  }

  const divider = <div className="bg-ds-border h-5 w-px shrink-0" />;

  const toolbarSelectClass = "h-8 w-auto shrink-0 cursor-pointer px-2.5 py-1 text-xs";
  const quietButtonClass =
    "flex shrink-0 cursor-pointer items-center rounded-[var(--dt-radius-sm)] border border-ds-border-strong px-2.5 py-[5px] text-xs whitespace-nowrap text-ds-muted transition-colors hover:bg-ds-surface hover:text-ds-ink focus-visible:shadow-ds-focus";

  return (
    <div>
      <div className="editor-toolbar-top">
        {/* Object name */}
        <span title={objectName} className="text-ds-ink max-w-40 shrink-0 truncate text-[13px] font-semibold">
          {objectName}
        </span>

        {divider}

        {/* Category selector */}
        <Select
          value={category}
          onChange={(e) => {
            onCategoryChange(e.target.value as ObjectCategory);
          }}
          className={toolbarSelectClass}
        >
          {CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>

        {divider}

        {/* Preset style buttons */}
        {presets.map((p) => (
          <button
            key={p.key}
            onClick={() => {
              handlePresetClick(p.key, p.basePrompt);
            }}
            title={p.description}
            className={cn(
              "focus-visible:shadow-ds-focus shrink-0 cursor-pointer rounded-[var(--dt-radius-sm)] border px-3 py-[5px] text-xs font-medium whitespace-nowrap transition-colors",
              selectedStyleKey === p.key
                ? "border-ds-primary/60 bg-ds-primary-soft text-ds-primary"
                : "border-ds-border-strong bg-ds-canvas text-ds-text hover:bg-ds-surface hover:text-ds-ink",
            )}
          >
            {p.label}
          </button>
        ))}

        {/* Instructions toggle */}
        <button
          onClick={() => {
            setShowInstructions(!showInstructions);
          }}
          className={cn(quietButtonClass, showInstructions && "bg-ds-surface text-ds-ink")}
        >
          + Prompt
        </button>

        {/* Saved prompts drawer */}
        <button onClick={onOpenPrompts} title="Moje style i prompty" className={cn(quietButtonClass, "px-2")}>
          <BookmarkCheck size={14} />
        </button>

        {divider}

        {/* Model selector */}
        <Select
          value={selectedModel}
          onChange={(e) => {
            onModelChange(e.target.value);
          }}
          title="Model AI do transformacji"
          className={toolbarSelectClass}
        >
          <optgroup label="Generują obraz bezpośrednio">
            {TRANSFORMATION_MODELS.filter((m) => m.supportsImageOutput).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Ulepszają prompt → Gemini generuje (2-step)">
            {TRANSFORMATION_MODELS.filter((m) => !m.supportsImageOutput).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </optgroup>
        </Select>

        {/* Spacer */}
        <div className="min-w-2 flex-1" />

        {/* Transform button */}
        <Button
          size="sm"
          onClick={handleTransform}
          disabled={!selectedPreset || isTransforming}
          title={!selectedPreset ? "Wybierz styl transformacji" : undefined}
          className="font-semibold"
        >
          {isTransforming ? "Transformuję…" : "▶ Zastosuj"}
        </Button>

        {/* Save object button */}
        {isSaveable && (
          <Button size="sm" variant="success" onClick={onSave} className="font-semibold">
            Zapisz
          </Button>
        )}
      </div>

      {/* Expandable prompt editor */}
      {showInstructions && (
        <div className="border-ds-border bg-ds-surface flex items-start gap-2 border-b px-5 pt-2 pb-2.5">
          <Textarea
            value={instructions}
            onChange={(e) => {
              setInstructions(e.target.value);
            }}
            placeholder="Zmodyfikuj prompt lub dodaj własne instrukcje do stylu…"
            rows={2}
            className="min-h-0 flex-1 resize-none text-[13px]"
          />
          <button
            onClick={onOpenPrompts}
            title="Zapisz lub wczytaj styl"
            className={cn(quietButtonClass, "bg-ds-canvas self-stretch py-1.5")}
          >
            Style →
          </button>
        </div>
      )}
    </div>
  );
});

export default TransformToolbar;
