import { describe, it, expect } from "vitest";
import { parseVerdict, ProductAlteredError } from "./product-integrity";

describe("parseVerdict", () => {
  it("same product", () => {
    expect(parseVerdict('{"same_product": true, "changes": []}')).toEqual({ verdict: "same" });
  });

  it("altered product with changes, JSON inside prose or code fences", () => {
    const raw =
      'Here you go:\n```json\n{"same_product": false, "changes": ["paint changed to red", " added banner "]}\n```';
    expect(parseVerdict(raw)).toEqual({ verdict: "altered", changes: ["paint changed to red", "added banner"] });
  });

  it("altered without details still counts as altered", () => {
    expect(parseVerdict('{"same_product": false}')).toEqual({ verdict: "altered", changes: ["product changed"] });
  });

  it.each([
    ["", "no_json"],
    ["I cannot compare these images.", "no_json"],
    ["{not json}", "bad_json"],
    ['{"same": true}', "bad_shape"],
  ])("unknown for %j", (raw, reason) => {
    expect(parseVerdict(raw)).toEqual({ verdict: "unknown", reason });
  });
});

describe("ProductAlteredError", () => {
  it("carries the changes and a stable code in the message", () => {
    const err = new ProductAlteredError(["logo replaced"]);
    expect(err.changes).toEqual(["logo replaced"]);
    expect(err.message).toBe("product_altered: logo replaced");
  });
});
