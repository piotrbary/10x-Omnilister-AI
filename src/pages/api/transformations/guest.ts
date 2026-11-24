import type { APIRoute } from "astro";
import { findOverrideAttempt, PROMPT_REJECTED } from "@/lib/prompt-safety";
import { ModelRefusedError, ProductAlteredError } from "@/lib/product-integrity";
import { buildPrompt } from "@/lib/transformation-styles";
import { generateFull } from "@/lib/openrouter-images";
import { aiConfig, TRANSFORMATION_MODELS } from "@/lib/config";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK = 32768;
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

// No auth by design (guest editor). Cost guard: only image-output models from the UI's
// allowlist are accepted, so a caller cannot pick an arbitrary (expensive) model.
// Rate limited per IP in the middleware (security-notes.md §5a).
const GUEST_MODELS = new Set(TRANSFORMATION_MODELS.filter((m) => m.supportsImageOutput).map((m) => m.id));
export const POST: APIRoute = async (context) => {
  try {
    const body = (await context.request.json()) as {
      imageBase64?: string;
      mimeType?: string;
      style_name?: string;
      custom_prompt?: string;
      model?: string;
    };

    if (!body.imageBase64 || !body.mimeType || !body.style_name) {
      return json({ error: "Missing required fields: imageBase64, mimeType, style_name" }, 400);
    }

    const model = body.model ?? aiConfig.transformationModel;
    if (!GUEST_MODELS.has(model)) {
      return json({ error: "unsupported_model" }, 400);
    }

    // Layer 2: refuse instruction-override text before any paid call (security-notes.md §11.2).
    if (findOverrideAttempt(body.custom_prompt) || findOverrideAttempt(body.style_name)) {
      return json({ error: PROMPT_REJECTED }, 400);
    }

    const imageBytes = base64ToUint8Array(body.imageBase64);
    const prompt = buildPrompt(body.style_name, body.custom_prompt);

    const { buffer } = await generateFull(imageBytes, prompt, body.mimeType, [], model);
    return json({ result_base64: uint8ArrayToBase64(buffer) });
  } catch (err) {
    if (err instanceof ProductAlteredError) {
      // Layer 3: the result changed the product itself → the image is not returned.
      return json({ error: "product_altered", changes: err.changes }, 422);
    }
    if (err instanceof ModelRefusedError) {
      // The model declined (usually: the request asked to change the product).
      return json({ error: "model_refused" }, 422);
    }
    console.error("guest transform failed", err);
    return json({ error: "Transform failed" }, 500); // never echo provider / internal messages
  }
};
