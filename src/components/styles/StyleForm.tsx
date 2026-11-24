import { useState } from "react";
import { transformErrorMessage } from "@/lib/transform-errors";
import type { ObjectCategory } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Label, Textarea } from "@/components/ui/field";

interface CreatedStyle {
  id: string;
  name: string;
  category: string;
  prompt: string;
  description: string | null;
  is_public: boolean;
  usage_count: number;
  created_at: string;
}

interface StyleFormProps {
  category: ObjectCategory;
  initialPrompt?: string;
  onSuccess: (style: CreatedStyle) => void;
  onCancel?: () => void;
}

const CATEGORY_LABELS: Record<ObjectCategory, string> = {
  car: "Car",
  "real-estate": "Real Estate",
  item: "Item",
};

export function StyleForm({ category, initialPrompt = "", onSuccess, onCancel }: StyleFormProps) {
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState(initialPrompt);
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/styles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          prompt,
          description: description || undefined,
          is_public: isPublic,
        }),
      });

      if (res.status === 401) {
        window.location.assign("/auth/signin");
        return;
      }

      const data = (await res.json()) as { style?: CreatedStyle; error?: unknown };
      if (!res.ok || !data.style) {
        setError(
          typeof data.error === "string" ? transformErrorMessage(data.error, data.error) : "Failed to save style",
        );
        return;
      }

      onSuccess(data.style);
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label className="mb-0">
          Style name <span className="text-ds-danger">*</span>
        </Label>
        <Input
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
          maxLength={80}
          required
          placeholder="e.g. Moody Studio"
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-ds-ink text-sm font-medium">Category</span>
        <div className="border-ds-border bg-ds-surface text-ds-muted rounded-[var(--dt-radius-md)] border px-3 py-2 text-sm">
          {CATEGORY_LABELS[category]}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Label className="mb-0">
          Prompt <span className="text-ds-danger">*</span>
        </Label>
        <Textarea
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
          }}
          minLength={10}
          maxLength={2000}
          required
          rows={4}
          placeholder="Describe the visual transformation style…"
          className="resize-none"
        />
        <FieldHint className="mt-0">{prompt.length}/2000</FieldHint>
      </div>

      <div className="flex flex-col gap-1">
        <Label className="mb-0">
          Description <span className="text-ds-muted font-normal">(optional)</span>
        </Label>
        <Textarea
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
          maxLength={300}
          rows={2}
          placeholder="Short description shown on style cards…"
          className="resize-none"
        />
      </div>

      <label className="flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={isPublic}
          onChange={(e) => {
            setIsPublic(e.target.checked);
          }}
          className="accent-ds-primary focus-visible:shadow-ds-focus size-4 rounded focus-visible:outline-none"
        />
        <span className="text-ds-text text-sm">Make public — share with all users</span>
      </label>

      {error && (
        <p className="border-ds-danger/25 bg-ds-danger-soft text-ds-danger rounded-[var(--dt-radius-md)] border px-4 py-3 text-sm">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={loading}>
          {loading ? "Saving…" : "Save style"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
