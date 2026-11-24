import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// ODS accessibility contract (Design.md § Accessibility): every text/background pair the
// components use meets WCAG 2.2 AA — 4.5:1 for text, 3:1 for UI boundaries and focus.
// Values are read from design-tokens.css, so changing a token re-checks contrast.

const css = readFileSync(fileURLToPath(new URL("./design-tokens.css", import.meta.url)), "utf8");
const raw = new Map([...css.matchAll(/(--dt-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

function resolve(name: string): string {
  const value = raw.get(name);
  if (!value) throw new Error(`token ${name} not found`);
  const alias = /^var\((--dt-[\w-]+)\)$/.exec(value);
  return alias ? resolve(alias[1]) : value;
}

/** oklch(L C H) → linear sRGB (Björn Ottosson's OKLab matrices). Alpha is not allowed here. */
function oklchToLinearRgb(value: string): [number, number, number] {
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/.exec(value);
  if (!m) throw new Error(`not an opaque oklch() colour: ${value}`);
  const [L, C, H] = [Number(m[1]), Number(m[2]), (Number(m[3]) * Math.PI) / 180];
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s),
  ];
}

/** WCAG relative luminance works on linear-light sRGB, which is what we already have. */
const luminance = (token: string) => {
  const [r, g, b] = oklchToLinearRgb(resolve(token));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const UI = 3;

const pairs: [fg: string, bg: string, min: number, use: string][] = [
  ["--dt-color-text-strong", "--dt-color-canvas", TEXT, "headings on cards"],
  ["--dt-color-text-strong", "--dt-color-surface", TEXT, "headings on page"],
  ["--dt-color-text", "--dt-color-canvas", TEXT, "body text on cards"],
  ["--dt-color-text", "--dt-color-surface", TEXT, "body text on page"],
  ["--dt-color-text-muted", "--dt-color-canvas", TEXT, "secondary text on cards"],
  ["--dt-color-text-muted", "--dt-color-surface", TEXT, "secondary text on page"],
  ["--dt-color-text-subtle", "--dt-color-canvas", TEXT, "meta text on cards"],
  ["--dt-color-text-subtle", "--dt-color-surface", TEXT, "meta text on page"],
  ["--dt-color-primary", "--dt-color-canvas", TEXT, "links, ghost buttons"],
  ["--dt-color-primary", "--dt-color-tint-lavender", TEXT, "brand badge"],
  ["--dt-color-on-dark", "--dt-color-primary", TEXT, "primary button"],
  ["--dt-color-on-dark", "--dt-color-primary-pressed", TEXT, "primary button hover"],
  ["--dt-color-on-dark", "--dt-color-error", TEXT, "danger button"],
  ["--dt-color-on-dark", "--dt-color-success", TEXT, "success button"],
  ["--dt-color-on-dark", "--dt-color-brand-navy", TEXT, "night bar"],
  ["--dt-color-success", "--dt-color-success-soft", TEXT, "success badge/alert"],
  ["--dt-color-warning", "--dt-color-warning-soft", TEXT, "warning badge/alert"],
  ["--dt-color-error", "--dt-color-error-soft", TEXT, "danger badge/alert"],
  ["--dt-color-info", "--dt-color-info-soft", TEXT, "info alert"],
  ["--dt-color-success", "--dt-color-canvas", TEXT, "score text (good)"],
  ["--dt-color-warning", "--dt-color-canvas", TEXT, "score text (medium)"],
  ["--dt-color-error", "--dt-color-canvas", TEXT, "error text"],
  ["--dt-color-border-strong", "--dt-color-canvas", UI, "input boundary (1.4.11)"],
  ["--dt-color-focus", "--dt-color-canvas", UI, "focus indicator (2.4.13)"],
  ["--dt-color-focus", "--dt-color-surface", UI, "focus indicator on page"],
];

describe("ODS colour contrast (WCAG 2.2 AA)", () => {
  it.each(pairs)("%s on %s ≥ %s:1 (%s)", (fg, bg, min) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it("the converter is calibrated: white on black is 21:1", () => {
    raw.set("--dt-test-white", "oklch(1 0 0)");
    raw.set("--dt-test-black", "oklch(0 0 0)");
    expect(contrast("--dt-test-white", "--dt-test-black")).toBeCloseTo(21, 1);
  });
});
