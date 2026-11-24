import { useState } from "react";
import { PRESET_STYLES } from "@/lib/transformation-styles";
import type { ObjectCategory } from "@/lib/config";

interface LibraryStyle {
  id: string;
  name: string;
  description: string | null;
  usage_count: number;
  is_mine: boolean;
  prompt: string;
}

interface StylePickerProps {
  category: ObjectCategory;
  onSelect: (styleKey: string, customOverride?: string, rawPrompt?: string) => void;
}

type Tab = "presets" | "library";

export function StylePicker({ category, onSelect }: StylePickerProps) {
  const [activeTab, setActiveTab] = useState<Tab>("presets");
  const [selectedPresetKey, setSelectedPresetKey] = useState<string | null>(null);
  const [selectedLibrary, setSelectedLibrary] = useState<LibraryStyle | null>(null);
  const [customPrompt, setCustomPrompt] = useState("");
  const [libraryStyles, setLibraryStyles] = useState<LibraryStyle[] | null>(null);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const presets = PRESET_STYLES[category];
  const activePreset = presets.find((p) => p.key === selectedPresetKey);
  const canTransform = selectedPresetKey !== null || selectedLibrary !== null;

  async function loadLibrary() {
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      const res = await fetch(`/api/styles?category=${category}`);
      if (!res.ok) throw new Error("Failed to load library");
      const data = (await res.json()) as { styles: LibraryStyle[] };
      setLibraryStyles(data.styles);
    } catch {
      setLibraryError("Could not load library styles");
    } finally {
      setLibraryLoading(false);
    }
  }

  function handleTabChange(tab: Tab) {
    setActiveTab(tab);
    if (tab === "library" && libraryStyles === null && !libraryLoading) {
      void loadLibrary();
    }
  }

  function handlePresetSelect(key: string, basePrompt: string) {
    setSelectedPresetKey(key);
    setSelectedLibrary(null);
    setCustomPrompt(basePrompt);
  }

  function handleLibrarySelect(style: LibraryStyle) {
    setSelectedLibrary(style);
    setSelectedPresetKey(null);
  }

  function handleTransform() {
    const override = customPrompt.trim() || undefined;
    if (selectedPresetKey && activePreset) {
      onSelect(selectedPresetKey, override, activePreset.basePrompt);
    } else if (selectedLibrary) {
      onSelect(selectedLibrary.id, override, selectedLibrary.prompt);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Tab bar */}
      <div className="bg-ds-surface border-ds-border flex rounded-xl border p-1">
        {(["presets", "library"] as Tab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => {
              handleTabChange(tab);
            }}
            className={`focus-visible:shadow-ds-focus flex-1 rounded-lg px-4 py-2 text-sm font-medium capitalize transition-colors focus-visible:outline-none ${
              activeTab === tab ? "bg-ds-canvas text-ds-ink shadow-ds-1" : "text-ds-muted hover:text-ds-ink"
            }`}
          >
            {tab === "presets" ? "Presets" : "Library"}
          </button>
        ))}
      </div>

      {/* Presets tab */}
      {activeTab === "presets" && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {presets.map((preset) => (
            <button
              key={preset.key}
              onClick={() => {
                handlePresetSelect(preset.key, preset.basePrompt);
              }}
              className={`focus-visible:shadow-ds-focus rounded-xl border p-4 text-left transition-colors focus-visible:outline-none ${
                selectedPresetKey === preset.key
                  ? "border-ds-primary bg-ds-primary-soft text-ds-ink ring-ds-primary ring-1"
                  : "border-ds-border bg-ds-canvas text-ds-text shadow-ds-1 hover:border-ds-border-strong hover:bg-ds-surface"
              }`}
            >
              <div className="font-medium">{preset.label}</div>
              <div className="text-ds-muted mt-1 text-xs">{preset.description}</div>
            </button>
          ))}
        </div>
      )}

      {/* Library tab */}
      {activeTab === "library" && (
        <div className="min-h-[120px]">
          {libraryLoading && (
            <div className="flex items-center justify-center py-8">
              <span className="border-ds-border border-t-ds-primary size-6 animate-spin rounded-full border-2" />
            </div>
          )}
          {libraryError && <p className="text-ds-danger py-4 text-center text-sm">{libraryError}</p>}
          {!libraryLoading && libraryStyles !== null && libraryStyles.length === 0 && (
            <div className="py-6 text-center">
              <p className="text-ds-muted text-sm">No library styles for this category yet.</p>
              <a
                href="/styles/new"
                className="text-ds-primary hover:text-ds-primary-hover mt-2 inline-block text-sm font-medium hover:underline"
              >
                Create the first one →
              </a>
            </div>
          )}
          {!libraryLoading && libraryStyles !== null && libraryStyles.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {libraryStyles.map((style) => (
                <button
                  key={style.id}
                  onClick={() => {
                    handleLibrarySelect(style);
                  }}
                  className={`focus-visible:shadow-ds-focus rounded-xl border p-4 text-left transition-colors focus-visible:outline-none ${
                    selectedLibrary?.id === style.id
                      ? "border-ds-primary bg-ds-primary-soft text-ds-ink ring-ds-primary ring-1"
                      : "border-ds-border bg-ds-canvas text-ds-text shadow-ds-1 hover:border-ds-border-strong hover:bg-ds-surface"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium">{style.name}</span>
                    <span className="bg-ds-surface text-ds-muted border-ds-border shrink-0 rounded-full border px-2 py-0.5 text-xs">
                      {style.usage_count}×
                    </span>
                  </div>
                  {style.description && <div className="text-ds-muted mt-1 text-xs">{style.description}</div>}
                  {style.is_mine && (
                    <span className="bg-ds-primary-soft text-ds-primary mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium">
                      My style
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Custom prompt override */}
      <div className="flex flex-col gap-1">
        <label className="text-ds-text text-xs font-medium">
          Additional instructions <span className="font-normal">(optional)</span>
        </label>
        <textarea
          value={customPrompt}
          onChange={(e) => {
            setCustomPrompt(e.target.value);
          }}
          placeholder="Add extra instructions or override the style prompt…"
          rows={3}
          className="border-ds-border-strong bg-ds-canvas text-ds-ink placeholder:text-ds-subtle focus-visible:border-ds-primary focus-visible:shadow-ds-focus w-full resize-none rounded-xl border px-4 py-3 text-sm focus-visible:outline-none"
        />
      </div>

      {/* Transform button */}
      <button
        onClick={handleTransform}
        disabled={!canTransform}
        className="bg-ds-primary text-ds-on-primary shadow-ds-1 hover:bg-ds-primary-hover focus-visible:shadow-ds-focus w-full rounded-xl py-3 text-sm font-medium transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
      >
        Transform
      </button>
    </div>
  );
}
