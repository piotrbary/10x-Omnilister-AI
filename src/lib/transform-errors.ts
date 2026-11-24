// User-facing (Polish) messages for the fixed error codes of the transformation and
// style APIs. Safe to import in client components.

const MESSAGES: Record<string, string> = {
  prompt_rejected:
    "Instrukcje wyglądają na próbę obejścia zasad (np. „zignoruj poprzednie instrukcje”). Opisz tylko tło, światło i kadr.",
  product_altered:
    "Model zmienił sam produkt, więc odrzuciliśmy wynik. Opisz tylko tło, światło i kadr — produkt zostaje bez zmian.",
  model_refused:
    "Model odmówił wykonania — instrukcje prosiły o zmianę samego produktu. Opisz tylko tło, światło i kadr.",
  rate_limited: "Za dużo prób. Spróbuj ponownie za minutę.",
  unsupported_model: "Ten model nie jest dostępny.",
};

/**
 * Message for an API error code (or a failed job's log text), else the fallback.
 * A job's error_message is the internal processing log (provider responses included):
 * callers pass a generic fallback for it, never the log itself.
 */
export function transformErrorMessage(codeOrText: string | null | undefined, fallback: string): string {
  if (!codeOrText) return fallback;
  if (MESSAGES[codeOrText]) return MESSAGES[codeOrText];
  if (codeOrText.includes("product_altered")) return MESSAGES.product_altered;
  if (codeOrText.includes("model_refused")) return MESSAGES.model_refused;
  return fallback;
}
