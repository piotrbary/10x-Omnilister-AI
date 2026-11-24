#!/usr/bin/env node
// Omnilister Design System guard (Design.md § Governance).
// Fails when UI code bypasses the tokens: default Tailwind palette colours
// (bg-purple-600, text-white/50, …), hard-coded colours (#hex, rgb()), or retired
// utilities (bg-cosmic). Use the ds-* utilities or var(--dt-*) instead.
//
//   node scripts/check-design-system.mjs            # whole src/
//   node scripts/check-design-system.mjs a.tsx b.astro
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const EXTENSIONS = [".tsx", ".astro", ".jsx"];
const IGNORE = [/\.test\.[jt]sx?$/, /[\\/]src[\\/]styles[\\/]/]; // tokens live in src/styles

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const UTIL =
  "bg|text|border|border-[trblxy]|ring|ring-offset|from|via|to|fill|stroke|outline|divide|placeholder|shadow|decoration|caret|accent";

const RULES = [
  {
    name: "default Tailwind palette colour",
    re: new RegExp(`(?<![\\w-])(?:[a-z-]+:)*(?:${UTIL})-(?:${PALETTE})-\\d{2,3}(?:/\\d+)?(?![\\w-])`, "g"),
  },
  {
    name: "white/black utility",
    re: new RegExp(`(?<![\\w-])(?:[a-z-]+:)*(?:${UTIL})-(?:white|black)(?:/\\d+)?(?![\\w-])`, "g"),
  },
  { name: "retired utility", re: /(?<![\w-])bg-cosmic(?![\w-])/g },
  { name: "hard-coded colour", re: /(?<![\w&])#[0-9a-fA-F]{3,8}(?![\w-])|\brgba?\(\s*\d/g },
];

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const args = process.argv.slice(2);
const files = (args.length ? args.map((f) => join(ROOT, f)) : walk(join(ROOT, "src"))).filter(
  (f) => EXTENSIONS.some((ext) => f.endsWith(ext)) && !IGNORE.some((re) => re.test(f)),
);

const problems = [];
for (const file of files) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, index) => {
    if (line.includes("ds-allow")) return; // documented escape hatch, e.g. brand logos
    for (const rule of RULES) {
      for (const match of line.matchAll(rule.re)) {
        problems.push(`${relative(ROOT, file)}:${index + 1}  ${rule.name}: ${match[0]}`);
      }
    }
  });
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(
    `\n✖ ${problems.length} design-system violation(s). Use ds-* utilities or var(--dt-*) — see Design.md.`,
  );
  process.exit(1);
}
console.log(`✔ design system: ${files.length} files clean`);
