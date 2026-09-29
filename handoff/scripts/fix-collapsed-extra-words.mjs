// One-off: `extra_words: ["a, b, c"]` (one string) -> `extra_words: [a, b, c]`.
// Word-bank tiles split on spaces, so the collapsed form shows the learner a
// single tile reading "a, b, c". Only lines whose split yields >=2 plain
// tokens are touched; anything else is printed and skipped.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "C:/Users/Owner/Desktop/tagalog/packages/content/course/en-tl/units";
const write = process.argv.includes("--write");
const RISKY = /^(y|n|yes|no|true|false|on|off|null|~)$/i;
const PLAIN = /^[\p{L}][\p{L}\p{N}'\-]*$/u; // one tile: no spaces, no YAML-special chars
const emit = (item) => (PLAIN.test(item) && !RISKY.test(item) ? item : JSON.stringify(item));

let fixed = 0;
let skipped = 0;
let filesTouched = 0;
for (const file of readdirSync(dir).filter((f) => /^\d{3}-.*\.yaml$/.test(f)).sort()) {
  const path = join(dir, file);
  const text = readFileSync(path, "utf8");
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  let changed = false;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\s+extra_words:\s*)\[\s*"([^"\\]*,[^"\\]*)"\s*\]\s*$/);
    if (!m) continue;
    const items = m[2].split(/,\s*/).map((s) => s.trim()).filter(Boolean);
    if (items.length < 2 || new Set(items.map((s) => s.toLowerCase())).size !== items.length) {
      skipped++;
      console.log(`SKIP ${file}:${i + 1}: ${lines[i].trim()}`);
      continue;
    }
    lines[i] = `${m[1]}[${items.map(emit).join(", ")}]`;
    fixed++;
    changed = true;
  }
  if (changed) {
    filesTouched++;
    if (write) writeFileSync(path, lines.join(eol));
  }
}
console.log(`${write ? "fixed" : "would fix"} ${fixed} lines in ${filesTouched} files; skipped ${skipped}`);
