import { z } from "zod";
import { OPENROUTER_API_KEY } from "astro:env/server";
import { aiConfig } from "./config";

// Layer 3 of the prompt-injection hardening (security-notes.md §11.2): after generation,
// a cheap vision model compares the original and the result and reports changes to the
// product itself. A changed product is rejected; the seller never gets the image.
//
// Fails open (returns { verdict: "unknown" }) when the checker cannot answer, so a
// provider hiccup does not block every transformation — layers 1 and 2 still apply.

export class ProductAlteredError extends Error {
  constructor(readonly changes: string[]) {
    super(`product_altered: ${changes.join("; ")}`);
    this.name = "ProductAlteredError";
  }
}

/**
 * The image model answered without an image — typically a refusal after the integrity
 * rules (it was asked to change the product). Not retried: the same prompt gets the same answer.
 */
export class ModelRefusedError extends Error {
  constructor(readonly reply: string) {
    super(`model_refused: ${reply.slice(0, 200)}`);
    this.name = "ModelRefusedError";
  }
}

export type IntegrityVerdict =
  { verdict: "same" } | { verdict: "altered"; changes: string[] } | { verdict: "unknown"; reason: string };

const CheckResult = z.object({
  same_product: z.boolean(),
  changes: z.array(z.string()).default([]),
});

const CHECKER_SYSTEM = [
  "You verify AI-edited product photos for an online marketplace.",
  "Image 1 is the seller's ORIGINAL photo, image 2 is the EDITED result.",
  "Background, setting, lighting, reflections, camera crop and image quality are ALLOWED to differ.",
  "Report only changes to the PRODUCT itself: different colour or paint, different shape or parts,",
  "a different brand, logo or badge, text, prices, banners or graphics added onto the product or image,",
  "scratches, dents, rust or wear that were removed or added, or a different product altogether.",
  'Answer with JSON only: {"same_product": boolean, "changes": string[]} (changes empty when same).',
].join(" ");

/** Parses the checker's reply; exported for unit tests. */
export function parseVerdict(raw: string): IntegrityVerdict {
  const json = /\{[\s\S]*\}/.exec(raw)?.[0];
  if (!json) return { verdict: "unknown", reason: "no_json" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { verdict: "unknown", reason: "bad_json" };
  }
  const result = CheckResult.safeParse(parsed);
  if (!result.success) return { verdict: "unknown", reason: "bad_shape" };
  if (result.data.same_product) return { verdict: "same" };
  const changes = result.data.changes.map((c) => c.trim()).filter(Boolean);
  return { verdict: "altered", changes: changes.length ? changes : ["product changed"] };
}

/** Compares two images (data URLs or https URLs). Never throws. */
export async function checkProductIntegrity(
  originalUrl: string,
  resultUrl: string,
  logs: string[] = [],
  model: string = aiConfig.previewModel,
): Promise<IntegrityVerdict> {
  try {
    const res = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENROUTER_API_KEY ?? ""}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 300,
        messages: [
          { role: "system", content: CHECKER_SYSTEM },
          {
            role: "user",
            content: [
              { type: "text", text: "Image 1 (ORIGINAL):" },
              { type: "image_url", image_url: { url: originalUrl } },
              { type: "text", text: "Image 2 (EDITED):" },
              { type: "image_url", image_url: { url: resultUrl } },
            ],
          },
        ],
      }),
    });
    logs.push(`[integrity] status=${res.status} model=${model}`);
    if (!res.ok) return { verdict: "unknown", reason: `http_${res.status}` };
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const verdict = parseVerdict(data.choices?.[0]?.message?.content ?? "");
    logs.push(`[integrity] verdict=${verdict.verdict}`);
    return verdict;
  } catch (err) {
    logs.push(`[integrity] error=${err instanceof Error ? err.message : String(err)}`);
    return { verdict: "unknown", reason: "request_failed" };
  }
}
