// One-off: an audio ref must name ONE spoken phrase. The compiler keeps the
// first text it sees per ref, so a ref reused for another phrase makes the
// later exercise speak the earlier sentence (204 of these are `listen`
// exercises, where the learner is graded against what they did NOT hear).
//
// For each conflicted ref: the phrase whose snake_case IS the ref keeps it
// (else the first phrase does); every other phrase gets a ref from its own text.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const pkg = "C:/Users/Owner/Desktop/tagalog/packages/content";
const require = createRequire(`${pkg}/package.json`);
const { parse } = require("yaml");
const dir = `${pkg}/course/en-tl/units`;
const write = process.argv.includes("--write");

// reuse the QA script's parse cache: parsing is ~0.4 s/file on this machine
let cache = {};
try { cache = JSON.parse(readFileSync(`${pkg}/node_modules/.cache/qa-units.json`, "utf8")); } catch {}
function load(file) {
  const path = join(dir, file);
  const st = statSync(path);
  const hit = cache[file];
  return hit?.stamp === `${st.mtimeMs}:${st.size}` ? hit.raw : parse(readFileSync(path, "utf8"));
}

const spoken = (v) => v.trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const fold = (v) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’]/g, "");
const snakeWords = (v) => fold(v).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);

function textOf(ex) {
  if (ex.audio_text) return ex.audio_text;
  if (ex.type === "translate") return ex.prompt_tl ?? ex.answer_tl ?? null;
  if (ex.type === "listen") return ex.answer_tl;
  if (ex.type === "fill_blank") return ex.sentence.replace("___", ex.answer);
  return null;
}

const files = readdirSync(dir).filter((f) => /^\d{3}-.*\.yaml$/.test(f)).sort();
/** every audio use, in compile order */
const uses = [];
/** ref -> Map(spokenText -> first raw text) */
const byRef = new Map();
for (const file of files) {
  const unit = load(file);
  let n = 0;
  for (const lesson of unit.lessons ?? [])
    for (const ex of lesson.exercises ?? []) {
      n++;
      if (!ex.audio) continue;
      const text = textOf(ex);
      uses.push({ file, ordinal: n, ref: ex.audio, text, type: ex.type });
      if (!byRef.has(ex.audio)) byRef.set(ex.audio, new Map());
      if (text && !byRef.get(ex.audio).has(spoken(text))) byRef.get(ex.audio).set(spoken(text), text);
    }
}

const recordedDir = `${pkg}/audio/en-tl`; // audioDir in src/compile.ts
const hasRecording = (ref) => existsSync(join(recordedDir, `${ref}.mp3`));

/** `${ref}\u0000${spokenText}` -> new ref */
const renames = new Map();
const taken = new Map([...byRef].map(([ref, texts]) => [ref, new Set(texts.keys())]));
let conflictedRefs = 0;
const recordedConflicts = [];
for (const [ref, texts] of byRef) {
  if (texts.size < 2) continue;
  conflictedRefs++;
  if (hasRecording(ref)) { recordedConflicts.push(ref); continue; }
  const keys = [...texts.keys()];
  const owner = keys.find((k) => snakeWords(texts.get(k)).join("_") === ref) ?? keys[0];
  for (const key of keys) {
    if (key === owner) continue;
    const words = snakeWords(texts.get(key));
    const candidates = [words.slice(0, 8).join("_"), words.join("_").slice(0, 80).replace(/_+$/, "")];
    candidates.push(`${candidates[0]}_${createHash("sha1").update(key).digest("hex").slice(0, 4)}`);
    const pick = candidates.find((c) => c && c !== ref && (!taken.has(c) || (taken.get(c).size === 1 && taken.get(c).has(key))));
    if (!pick) throw new Error(`no free ref for "${texts.get(key)}"`);
    if (!taken.has(pick)) taken.set(pick, new Set());
    taken.get(pick).add(key);
    renames.set(`${ref}\u0000${key}`, pick);
  }
  taken.set(ref, new Set([owner]));
}

// apply: locate each exercise by ordinal (count of "- type:" lines) and swap its audio line
let edits = 0;
const touched = new Set();
const samples = [];
for (const file of files) {
  const mine = uses.filter((u) => u.file === file && u.text && renames.has(`${u.ref}\u0000${spoken(u.text)}`));
  if (mine.length === 0) continue;
  const path = join(dir, file);
  const src = readFileSync(path, "utf8");
  const eol = src.includes("\r\n") ? "\r\n" : "\n";
  const lines = src.split(/\r?\n/);
  const starts = [];
  lines.forEach((line, i) => { if (/^\s+- type:\s/.test(line)) starts.push(i); });
  const total = uses.filter((u) => u.file === file).length; // sanity only below
  for (const u of mine) {
    const from = starts[u.ordinal - 1];
    const to = starts[u.ordinal] ?? lines.length;
    if (from === undefined) throw new Error(`${file}: exercise #${u.ordinal} not found by line scan`);
    const typeOnLine = lines[from].match(/- type:\s*(\S+)/)[1];
    if (typeOnLine !== u.type) throw new Error(`${file}: exercise #${u.ordinal} is ${typeOnLine} on disk, ${u.type} parsed`);
    let hit = -1;
    for (let i = from; i < to; i++) if (new RegExp(`^\\s+audio:\\s*["']?${u.ref}["']?\\s*$`).test(lines[i])) { hit = i; break; }
    if (hit < 0) throw new Error(`${file}: exercise #${u.ordinal} has no "audio: ${u.ref}" line`);
    const next = renames.get(`${u.ref}\u0000${spoken(u.text)}`);
    lines[hit] = lines[hit].replace(/(audio:\s*)["']?[^"'\s]+["']?/, `$1${next}`);
    edits++;
    if (samples.length < 8) samples.push(`${file} #${u.ordinal} (${u.type}): ${u.ref} -> ${next}   // "${u.text}"`);
  }
  touched.add(file);
  if (write) writeFileSync(path, lines.join(eol));
  void total;
}

console.log(`conflicted refs: ${conflictedRefs}; with a real recording (left alone): ${recordedConflicts.length} ${recordedConflicts.join(" ")}`);
console.log(`${write ? "rewrote" : "would rewrite"} ${edits} audio lines in ${touched.size} files (${renames.size} new refs)`);
for (const s of samples) console.log("  " + s);
