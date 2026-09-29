/**
 * One-off repair for authored units whose flow-style YAML lost items to
 * commas inside unquoted scalars (`[Where is the table, please, ...]`) or
 * turned "No"/"Yes" into booleans. Only files that fail to parse or fail the
 * unit schema are touched, and only the offending lines within them.
 *
 *   pnpm --filter @aral/content exec tsx scripts/repair-flow-yaml.mjs [--write]
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { unitSchema } from "../src/schema.ts";

const write = process.argv.includes("--write");
const unitDir = join(import.meta.dirname, "..", "course", "en-tl", "units");
const files = readdirSync(unitDir).filter((f) => /^\d{3}-.*\.yaml$/.test(f)).sort();

const BOOLISH = /^(y|n|yes|no|true|false|on|off)$/i;

function unquote(value) {
  const trimmed = value.trim();
  if (/^"(?:[^"\\]|\\.)*"$/.test(trimmed)) return trimmed.slice(1, -1).replace(/\\(.)/g, "$1");
  if (/^'(?:[^']|'')*'$/.test(trimmed)) return trimmed.slice(1, -1).replace(/''/g, "'");
  return trimmed;
}

/**
 * Split a flow sequence body into items. `target` is the item count the schema
 * demands (3 for distractors); when the naive comma split overshoots it, the
 * extra fragments are commas the author left inside an unquoted phrase, so
 * they are folded back into the item before them.
 */
function splitItems(body, target) {
  // Start from the unquoted text so an earlier over-merge can be undone.
  const flat = body
    .split(/,\s*(?=(?:[^"]|"[^"]*")*$)/)
    .map(unquote)
    .join(", ");
  const items = flat.split(/,\s*/).map((item) => item.trim()).filter(Boolean);
  if (!target) return items;
  while (items.length > target) {
    const index = items.findIndex((item, i) => i > 0 && /^[a-z(]/.test(item));
    if (index === -1) break;
    items[index - 1] = `${items[index - 1]}, ${items[index]}`;
    items.splice(index, 1);
  }
  return items;
}

/** Split a flow mapping body on the commas that precede a `key:` pair. */
function splitPairs(body) {
  const parts = body.split(/,\s*(?=(?:[^"]|"[^"]*")*$)/);
  const pairs = [];
  for (const part of parts) {
    if (pairs.length > 0 && !/^[A-Za-z_][\w-]*:\s/.test(part)) {
      pairs[pairs.length - 1] += `, ${part}`;
    } else {
      pairs.push(part);
    }
  }
  return pairs.map((pair) => pair.trim()).filter(Boolean);
}

function quote(value) {
  const bare = value.replace(/^["'](.*)["']$/s, "$1");
  return `"${bare.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function needsQuoting(value) {
  const bare = value.replace(/^["'](.*)["']$/s, "$1");
  return BOOLISH.test(bare) || /[,:#]/.test(bare) || bare !== value;
}

const SEQ_KEYS = /^(\s*)(distractors|options|accept|extra_words|word_bank):\s*\[(.*)\]\s*$/;
const MAP_ITEM = /^(\s*)- \{(.*)\}\s*$/;
const SCALAR_KEYS =
  /^(\s*)(hint|prompt|answer|sentence|translation|title|description|audio_text|prompt_en|prompt_tl|answer_en|answer_tl):[ \t]+(\S.*?)\s*$/;

/** Re-emit a scalar that YAML would choke on (stray `"` or `: ` inside it). */
function repairScalar(value) {
  const quoted = /^"(?:[^"\\]|\\.)*"$/.test(value) || /^'(?:[^']|'')*'$/.test(value);
  if (quoted) return null;
  const risky = /:\s/.test(value) || value.startsWith('"') || value.startsWith("'") || /\s#/.test(value);
  if (!risky) return null;
  return value.includes('"')
    ? `'${value.replace(/'/g, "''")}'`
    : `"${value.replace(/\\/g, "\\\\")}"`;
}

function repairLine(line) {
  const scalar = line.match(SCALAR_KEYS);
  if (scalar) {
    const [, indent, key, value] = scalar;
    const fixed = repairScalar(value);
    if (fixed) return `${indent}${key}: ${fixed}`;
  }

  const seq = line.match(SEQ_KEYS);
  if (seq) {
    const [, indent, key, body] = seq;
    const items = splitItems(body, key === "distractors" ? 3 : 0);
    return `${indent}${key}: [${items.map(quote).join(", ")}]`;
  }

  const map = line.match(MAP_ITEM);
  if (map) {
    const [, indent, body] = map;
    const pairs = splitPairs(body);
    const rebuilt = pairs.map((pair) => {
      const at = pair.indexOf(":");
      if (at === -1) return pair;
      const key = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      return `${key}: ${needsQuoting(value) ? quote(value) : value}`;
    });
    const changed = rebuilt.join(", ") !== pairs.join(", ");
    if (!changed) return line;
    return `${indent}- { ${rebuilt.join(", ")} }`;
  }

  return line;
}

function parses(text) {
  try {
    parse(text);
    return true;
  } catch {
    return false;
  }
}

function valid(text) {
  try {
    return unitSchema.safeParse(parse(text)).success;
  } catch {
    return false;
  }
}

let repaired = 0;
const stillBroken = [];

for (const file of files) {
  const path = join(unitDir, file);
  const before = readFileSync(path, "utf8");
  if (valid(before)) continue;

  const eol = before.includes("\r\n") ? "\r\n" : "\n";
  const after = before.split(/\r?\n/).map(repairLine).join(eol);
  // Keep any repair that makes the file parseable, even when schema problems
  // remain — those are reported for a human pass.
  if (after !== before && parses(after)) {
    if (write) writeFileSync(path, after);
    repaired += 1;
  }
  if (!valid(after)) stillBroken.push(file);
}

console.log(`${repaired} files ${write ? "repaired" : "repairable"}, ${stillBroken.length} still broken`);
for (const file of stillBroken) console.log(`  ${file}`);
