// QA pass over authored units: schema, shape, and cross-file id collisions.
// Mirrors the per-exercise checks in src/compile.ts so an author gets the
// compiler's verdict in seconds instead of after the ~10 min course build.
//
//   pnpm --filter @aral/content exec tsx scripts/qa-units.mjs            # every authored unit
//   pnpm --filter @aral/content exec tsx scripts/qa-units.mjs 618 619    # report only these prefixes
//
// Cross-file checks (duplicate ids, audio refs) always read every authored
// unit; the prefixes only narrow which files' problems are printed.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { assertTranslateDirection, unitSchema, vocabFileSchema } from "../src/schema.ts";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, "..", "course", "en-tl", "units");
const files = readdirSync(dir).filter((f) => /^\d{3}-.*\.yaml$/.test(f)).sort();
const only = process.argv.slice(2);
const reported = (file) => only.length === 0 || only.some((prefix) => file.startsWith(prefix));

const unitIds = new Map();
const lessonIds = new Map();
/** audio ref -> { text, file } of the first exercise that gave it spoken text */
const audioTexts = new Map();
/** audio-bearing exercises with no text of their own, resolved after every source is read */
const textless = [];
const problems = [];
let lessons = 0;
let exercises = 0;

// Parsing is the slow part (hundreds of ms per unit on this course), and the
// cross-file checks need every unit on every run — so parsed YAML is cached
// by mtime+size. Only files that changed since the last run are re-parsed.
const cacheFile = resolve(here, "..", "node_modules", ".cache", "qa-units.json");
let cache = {};
try {
  cache = JSON.parse(readFileSync(cacheFile, "utf8"));
} catch {
  // first run, or an unreadable cache: parse everything
}
const nextCache = {};

function parseCached(file, path = join(dir, file)) {
  const stat = statSync(path);
  const stamp = `${stat.mtimeMs}:${stat.size}`;
  const hit = cache[file];
  const raw = hit?.stamp === stamp ? hit.raw : parse(readFileSync(path, "utf8"));
  nextCache[file] = { stamp, raw };
  return raw;
}

const normalized = (value) => value.trim().toLocaleLowerCase();
/** spoken text compares loosely: case, punctuation and spacing are not a different clip */
const spoken = (value) => normalized(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function duplicateIn(values) {
  const seen = new Set();
  for (const value of values) {
    const key = normalized(value);
    if (seen.has(key)) return value;
    seen.add(key);
  }
  return null;
}

/**
 * `extra_words: ["a, b, c"]` is valid YAML — a one-item list — but every item
 * is meant to be a tile, and a tile reading "a, b, c" is an author's flow
 * list that lost its brackets. 1,588 of these shipped in the first release.
 */
function collapsedList(values) {
  return values?.length === 1 && /^[\p{L}\p{N}'\-]+(,\s*[\p{L}\p{N}'\-]+)+$/u.test(values[0]) ? values[0] : null;
}

/** same rules as validateExercise in src/compile.ts */
function exerciseProblems(ex) {
  const out = [];
  for (const field of ["extra_words", "word_bank", "options", "distractors"]) {
    const collapsed = collapsedList(ex[field]);
    if (collapsed) out.push(`${field}: one item "${collapsed}" looks like a collapsed list — write [a, b, c]`);
  }
  const unique = (values, what) => {
    const dup = duplicateIn(values);
    if (dup !== null) out.push(`${what}: duplicate value "${dup}"`);
  };
  switch (ex.type) {
    case "choice":
      unique(ex.distractors, "distractors");
      if (ex.distractors.some((item) => normalized(item) === normalized(ex.answer)))
        out.push("the answer must not also appear in distractors");
      break;
    case "translate":
      try {
        assertTranslateDirection(ex, "translate");
      } catch (error) {
        out.push(error.message);
      }
      if (ex.accept) unique(ex.accept, "accept");
      break;
    case "listen":
      if (ex.accept) unique(ex.accept, "accept");
      break;
    case "match":
      unique(ex.pairs.map((pair) => pair.tl), "pairs.tl");
      unique(ex.pairs.map((pair) => pair.en), "pairs.en");
      break;
    case "fill_blank": {
      const blankCount = ex.sentence.match(/___/g)?.length ?? 0;
      if (blankCount !== 1) out.push(`sentence: expected exactly one ___, found ${blankCount}`);
      if (ex.options) {
        unique(ex.options, "options");
        if (!ex.options.some((item) => normalized(item) === normalized(ex.answer)))
          out.push(`options: must include the answer "${ex.answer}"`);
      }
      if (ex.accept) unique(ex.accept, "accept");
      break;
    }
  }
  return out;
}

/** the text the compiler would register for this exercise's audio ref */
function audioTextOf(ex) {
  if (ex.audio_text) return ex.audio_text;
  switch (ex.type) {
    case "translate":
      return ex.prompt_tl ?? ex.answer_tl ?? null;
    case "listen":
      return ex.answer_tl;
    case "fill_blank":
      return ex.sentence.replace("___", ex.answer);
    default:
      return null;
  }
}

for (const file of files) {
  const report = (message) => {
    if (reported(file)) problems.push(`${file}: ${message}`);
  };
  let raw;
  try {
    raw = parseCached(file);
  } catch (error) {
    report(`unparseable YAML — ${error.message.split(/\r?\n/, 1)[0]}`);
    continue;
  }
  const parsed = unitSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 3)) report(`${issue.path.join(".")}: ${issue.message}`);
    continue;
  }
  const unit = parsed.data;
  if (unitIds.has(unit.id)) report(`duplicate unit id "${unit.id}" (also ${unitIds.get(unit.id)})`);
  unitIds.set(unit.id, file);
  if (`${file}`.slice(4).replace(/\.yaml$/, "") !== unit.id) report(`filename slug does not match id "${unit.id}"`);
  if (!unit.section) report("missing section");

  for (const lesson of unit.lessons) {
    lessons += 1;
    exercises += lesson.exercises.length;
    if (lessonIds.has(lesson.id)) report(`duplicate lesson id "${lesson.id}" (also ${lessonIds.get(lesson.id)})`);
    lessonIds.set(lesson.id, file);

    lesson.exercises.forEach((ex, i) => {
      const where = `${lesson.id} ex${i + 1} (${ex.type})`;
      for (const problem of exerciseProblems(ex)) report(`${where}: ${problem}`);

      // The compiler keeps the first text it sees for a ref, so a ref reused
      // for a different phrase silently speaks the wrong words.
      const text = ex.audio ? audioTextOf(ex) : null;
      // A choice can't infer its spoken text; if nothing else (another
      // exercise, a vocab lemma) names it, the TTS fallback has nothing to say
      if (ex.audio && !text) textless.push({ file, where, ref: ex.audio });
      if (ex.audio && text) {
        const first = audioTexts.get(ex.audio);
        if (!first) audioTexts.set(ex.audio, { text, file });
        else if (spoken(first.text) !== spoken(text))
          report(`${where}: audio ref "${ex.audio}" already says "${first.text}" in ${first.file}, not "${text}"`);
      }
    });
  }
}

// Vocabulary: vocab.yaml plus the vocab/*.yaml shards must each parse, match
// the schema, and share one id namespace. Always reported — shards are not
// named after unit prefixes, and a broken one fails the whole course build.
const courseDir = resolve(dir, "..");
const vocabFiles = [
  "vocab.yaml",
  ...(existsSync(join(courseDir, "vocab"))
    ? readdirSync(join(courseDir, "vocab")).filter((f) => f.endsWith(".yaml")).sort().map((f) => `vocab/${f}`)
    : []),
];
const vocabIds = new Map();
let vocabEntries = 0;
let vocabOverrides = 0;
for (const file of vocabFiles) {
  let raw;
  try {
    raw = parseCached(file, join(courseDir, file));
  } catch (error) {
    problems.push(`${file}: unparseable YAML — ${error.message.split(/\r?\n/, 1)[0]}`);
    continue;
  }
  const parsed = vocabFileSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 3)) problems.push(`${file}: ${issue.path.join(".")}: ${issue.message}`);
    continue;
  }
  for (const entry of parsed.data) {
    vocabEntries += 1;
    // vocab lemmas are the other source of spoken text (compile.ts regAudio)
    if (entry.audio && !audioTexts.has(entry.audio)) audioTexts.set(entry.audio, { text: entry.lemma, file });
    // The compiler lets a later shard override an earlier id on purpose, so
    // only a repeat inside one file is a mistake; overrides are just counted.
    if (vocabIds.get(entry.id) === file) problems.push(`${file}: vocab id "${entry.id}" appears twice in this file`);
    else if (vocabIds.has(entry.id)) vocabOverrides += 1;
    vocabIds.set(entry.id, file);
  }
}

for (const { file, where, ref } of textless)
  if (!audioTexts.has(ref) && reported(file))
    problems.push(`${file}: ${where}: audio ref "${ref}" has no spoken text anywhere — add audio_text`);

// write-then-rename so two authors running this at once never read half a cache
mkdirSync(dirname(cacheFile), { recursive: true });
const tmp = `${cacheFile}.${process.pid}.tmp`;
writeFileSync(tmp, JSON.stringify(nextCache));
renameSync(tmp, cacheFile);

console.log(
  `${files.length} authored units, ${lessons} lessons, ${exercises} exercises; ${vocabEntries} vocab entries in ${vocabFiles.length} files (${vocabOverrides} overridden by a later shard)`,
);
if (problems.length === 0) console.log("no problems");
else {
  console.log(`${problems.length} problems:`);
  for (const problem of problems) console.log(`  ${problem}`);
  process.exitCode = 1;
}
