// One-off: `options: ["menu, mesa, sukli"]` (one string) -> `options: [menu, mesa, sukli]`.
// Only touches a line when the split yields >=2 items AND one of them is the
// exercise's own `answer:` (the nearest one above), so nothing is guessed.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "C:/Users/Owner/Desktop/tagalog/packages/content/course/en-tl/units";
const write = process.argv.includes("--write");
const RISKY = /^(y|n|yes|no|true|false|on|off|null|~)$/i;
const PLAIN = /^[\p{L}][\p{L}\p{N} '\-]*$/u;
const emit = (item) => (PLAIN.test(item) && !RISKY.test(item) ? item : JSON.stringify(item));
const norm = (s) => s.trim().toLocaleLowerCase();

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
    const m = lines[i].match(/^(\s+options:\s*)\[\s*"([^"\\]*,[^"\\]*)"\s*\]\s*$/);
    if (!m) continue;
    const items = m[2].split(/,\s*/).map((s) => s.trim()).filter(Boolean);
    // nearest `answer:` above, within this exercise
    let answer = null;
    for (let j = i - 1; j >= 0 && j > i - 8; j--) {
      const a = lines[j].match(/^\s+answer:\s*(.+?)\s*$/);
      if (a) { answer = a[1].replace(/^["']|["']$/g, ""); break; }
      if (/^\s+- type:/.test(lines[j])) break;
    }
    if (items.length < 2 || answer === null || !items.some((it) => norm(it) === norm(answer)) || new Set(items.map(norm)).size !== items.length) {
      skipped++;
      console.log(`SKIP ${file}:${i + 1}: ${lines[i].trim()} (answer=${answer})`);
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
