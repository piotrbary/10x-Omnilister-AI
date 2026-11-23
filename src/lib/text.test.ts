import { describe, it, expect } from "vitest";
import { cpLength, normText } from "./text";

describe("normText — mirrors public.norm_text()", () => {
  it("trims the same edge whitespace set as SQL", () => {
    expect(normText(" \t\n\r\f\vabc \t\n\r\f\v")).toBe("abc");
  });

  it("keeps inner whitespace and newlines", () => {
    expect(normText("  line 1\nline 2  ")).toBe("line 1\nline 2");
  });

  it("turns empty / whitespace-only / nullish input into null", () => {
    expect(normText("")).toBeNull();
    expect(normText("\t\t\t")).toBeNull();
    expect(normText(null)).toBeNull();
    expect(normText(undefined)).toBeNull();
  });

  it("does not trim non-ASCII spaces (SQL doesn't either)", () => {
    expect(normText(" x ")).toBe(" x ");
  });
});

describe("cpLength — Postgres char_length semantics", () => {
  it("counts an emoji as one character (String.length says 2)", () => {
    expect("😀".length).toBe(2);
    expect(cpLength("😀")).toBe(1);
    expect(cpLength("😀".repeat(10))).toBe(10);
  });

  it("counts Polish diacritics as one character each", () => {
    expect(cpLength("zażółć")).toBe(6);
  });
});
