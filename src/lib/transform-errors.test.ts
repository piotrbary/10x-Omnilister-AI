import { describe, it, expect } from "vitest";
import { transformErrorMessage } from "./transform-errors";

describe("transformErrorMessage", () => {
  it("maps known codes to Polish messages", () => {
    expect(transformErrorMessage("prompt_rejected", "x")).toMatch(/obejścia zasad/);
    expect(transformErrorMessage("product_altered", "x")).toMatch(/zmienił sam produkt/);
    expect(transformErrorMessage("rate_limited", "x")).toMatch(/Za dużo prób/);
    expect(transformErrorMessage("model_refused", "x")).toMatch(/odmówił/);
    expect(transformErrorMessage("[ERROR] model_refused: I can't", "x")).toMatch(/odmówił/);
  });

  it("recognises product_altered inside a failed job's log", () => {
    expect(transformErrorMessage("[3] …\n[ERROR] product_altered: paint changed", "x")).toMatch(/zmienił sam produkt/);
  });

  it("never returns an unknown log text, only the fallback", () => {
    const log = "[image] ERROR_BODY={provider internals} key=sk-or-v1…";
    expect(transformErrorMessage(log, "Transformacja zakończyła się błędem")).toBe(
      "Transformacja zakończyła się błędem",
    );
    expect(transformErrorMessage(null, "fallback")).toBe("fallback");
  });
});
