import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import type {
  CourseBundle,
  CourseIndex,
  Exercise,
  LessonMapShard,
  Section,
  SectionChunk,
  SectionStub,
  Unit,
  UnitChunk,
  UnitStub,
} from "@aral/core";
import {
  assertTranslateDirection,
  courseMetaSchema,
  unitSchema,
  vocabFileSchema,
  type AuthoredExercise,
  type AuthoredUnit,
} from "./schema";

/**
 * Compiles YAML course sources into an immutable, versioned JSON bundle
 * (CNT-03) plus a manifest. Run via `pnpm --filter @aral/content build`.
 *
 * Output:
 *   dist/course_en_tl.json        — the bundle clients consume
 *   dist/course_en_tl_v<N>.json   — the same bundle under its versioned name
 *   dist/manifest.json            — { courseId, version, bundle, audio }
 *   dist/lesson_xp.json           — lessonId -> xp, for API-side XP validation
 *   dist/web/                     — tiered chunks the web app fetches:
 *     index.json, sections/<id>.json, units/<unitId>.json,
 *     lessonmap/<shard>.json, vocab.json
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const courseDir = join(root, "course", "en-tl");
const audioDir = join(root, "audio", "en-tl");
const outDir = join(root, "dist");

// deterministic shuffle so bundles are reproducible build-to-build
function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = (h ^ c.charCodeAt(0)) * 16777619;
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), h | 1);
    h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Which lessonmap shard a lesson id belongs to. Sharding by the first
 * character keeps each file ~60 KB instead of one 1.6 MB map, and the web
 * app can compute the same name from a URL without loading anything first.
 * Anything outside [a-z0-9] collapses into one "_" shard so the name is
 * always a safe filename.
 */
export function shardOf(lessonId: string): string {
  const c = lessonId[0]?.toLowerCase() ?? "";
  return /[a-z0-9]/.test(c) ? c : "_";
}

function words(sentence: string): string[] {
  return sentence.replace(/[.,!?¡¿;:]/g, "").split(/\s+/).filter(Boolean);
}

function buildWordBank(answer: string, extra: string[] | undefined, seed: string): string[] {
  return seededShuffle([...words(answer), ...(extra ?? [])], seed);
}

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function assertUnique(values: string[], where: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    const key = normalized(value);
    if (seen.has(key)) throw new Error(`${where}: duplicate value "${value}"`);
    seen.add(key);
  }
}

function validateExercise(ex: AuthoredExercise, where: string): void {
  switch (ex.type) {
    case "choice":
      assertUnique(ex.distractors, `${where}.distractors`);
      if (ex.distractors.some((item) => normalized(item) === normalized(ex.answer)))
        throw new Error(`${where}: the answer must not also appear in distractors`);
      break;
    case "translate":
      assertTranslateDirection(ex, where);
      if (ex.accept) assertUnique(ex.accept, `${where}.accept`);
      break;
    case "listen":
      if (ex.accept) assertUnique(ex.accept, `${where}.accept`);
      break;
    case "match":
      assertUnique(ex.pairs.map((pair) => pair.tl), `${where}.pairs.tl`);
      assertUnique(ex.pairs.map((pair) => pair.en), `${where}.pairs.en`);
      break;
    case "fill_blank": {
      const blankCount = ex.sentence.match(/___/g)?.length ?? 0;
      if (blankCount !== 1) throw new Error(`${where}.sentence: expected exactly one ___, found ${blankCount}`);
      if (ex.options) {
        assertUnique(ex.options, `${where}.options`);
        if (!ex.options.some((item) => normalized(item) === normalized(ex.answer)))
          throw new Error(`${where}.options: must include the answer "${ex.answer}"`);
      }
      if (ex.accept) assertUnique(ex.accept, `${where}.accept`);
      break;
    }
  }
}

/** ref -> Tagalog text to speak (null when we can't infer it from context) */
const audioRefs = new Map<string, string | null>();

function regAudio(ref: string | undefined, text?: string) {
  if (!ref) return;
  if (!audioRefs.get(ref)) audioRefs.set(ref, text ?? null);
}

function compileExercise(ex: AuthoredExercise, id: string): Exercise {
  switch (ex.type) {
    case "choice":
      // a choice answer can be in either language (English answers were
      // poisoning audio_texts.json with English speech text under Tagalog
      // refs), so the text must be authored explicitly via audio_text.
      // Without it the ref is registered text-less; vocab lemmas or other
      // exercises may fill it in later — regAudio overwrites null-text entries.
      regAudio(ex.audio, ex.audio_text);
      return { id, type: "choice", prompt: ex.prompt, answer: ex.answer, distractors: ex.distractors, audio: ex.audio, hint: ex.hint };
    case "translate": {
      assertTranslateDirection(ex, id);
      const toBase = Boolean(ex.prompt_tl);
      const prompt = (toBase ? ex.prompt_tl : ex.prompt_en)!;
      const answer = (toBase ? ex.answer_en : ex.answer_tl)!;
      regAudio(ex.audio, ex.audio_text ?? (toBase ? ex.prompt_tl : ex.answer_tl));
      return {
        id,
        type: "translate_taps",
        direction: toBase ? "target_to_base" : "base_to_target",
        prompt,
        answer,
        accept: ex.accept,
        wordBank: ex.word_bank ?? buildWordBank(answer, ex.extra_words, id),
        grading: ex.grading && { ngNang: ex.grading.ng_nang, hyphens: ex.grading.hyphens },
        audio: ex.audio,
        hint: ex.hint,
      };
    }
    case "listen":
      regAudio(ex.audio, ex.audio_text ?? ex.answer_tl);
      return {
        id,
        type: "listen",
        audio: ex.audio,
        answer: ex.answer_tl,
        accept: ex.accept,
        wordBank: ex.word_bank ?? buildWordBank(ex.answer_tl, ex.extra_words, id),
        grading: ex.grading && { ngNang: ex.grading.ng_nang, hyphens: ex.grading.hyphens },
        hint: ex.hint,
      };
    case "match":
      return { id, type: "match_pairs", pairs: ex.pairs.map((p) => ({ left: p.tl, right: p.en })), hint: ex.hint };
    case "fill_blank":
      regAudio(ex.audio, ex.audio_text ?? ex.sentence.replace("___", ex.answer));
      return {
        id,
        type: "fill_blank",
        sentence: ex.sentence,
        translation: ex.translation,
        answer: ex.answer,
        // Authors list the answer first (every one of the course's 4,219
        // option lists does) and neither client reorders the chips, so
        // unshuffled the first chip is always right. Seeding with the exercise
        // id keeps builds reproducible and gives each review pass its own order.
        options: ex.options && seededShuffle(ex.options, id),
        accept: ex.accept,
        grading: ex.grading && { ngNang: ex.grading.ng_nang, hyphens: ex.grading.hyphens },
        audio: ex.audio,
        hint: ex.hint,
      };
  }
}

function compileUnit(authored: AuthoredUnit): Unit {
  return {
    id: authored.id,
    title: authored.title,
    section: authored.section,
    description: authored.description,
    tip: authored.tip,
    lessons: authored.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      xp: l.xp,
      exercises: l.exercises.map((ex, i) => {
        const id = ex.id ?? `${l.id}-ex${i + 1}`;
        // zod only checks shape; `options: ["a, b, c"]` is a valid one-item
        // list that leaves the learner a single button which never grades as
        // correct — and a lesson that cannot be finished blocks the course.
        validateExercise(ex, id);
        return compileExercise(ex, id);
      }),
    })),
  };
}

function main() {
  const meta = courseMetaSchema.parse(parse(readFileSync(join(courseDir, "course.yaml"), "utf8")));
  // Vocabulary lives in vocab.yaml plus any number of course/en-tl/vocab/*.yaml
  // shards, so separate authors can add words without touching one shared file.
  const vocabFiles = [
    join(courseDir, "vocab.yaml"),
    ...(existsSync(join(courseDir, "vocab"))
      ? readdirSync(join(courseDir, "vocab"))
          .filter((f) => f.endsWith(".yaml"))
          .sort()
          .map((f) => join(courseDir, "vocab", f))
      : []),
  ].filter((f) => existsSync(f));

  // Later shards win on duplicate ids so a shard can refine an earlier entry.
  const byVocabId = new Map<string, ReturnType<typeof vocabFileSchema.parse>[number]>();
  for (const file of vocabFiles) {
    const parsed = vocabFileSchema.safeParse(parse(readFileSync(file, "utf8")));
    if (!parsed.success) {
      console.error(`✗ ${file}:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
      process.exit(1);
    }
    for (const entry of parsed.data) byVocabId.set(entry.id, entry);
  }
  const vocab = [...byVocabId.values()];

  const unitFiles = readdirSync(join(courseDir, "units")).filter((f) => f.endsWith(".yaml")).sort();
  const units = unitFiles.map((f) => {
    const raw = parse(readFileSync(join(courseDir, "units", f), "utf8"));
    const parsed = unitSchema.safeParse(raw);
    if (!parsed.success) {
      console.error(`✗ ${f}:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
      process.exit(1);
    }
    return compileUnit(parsed.data);
  });

  // every unit's `section` must name a section declared in course.yaml
  const sectionIds = new Set((meta.sections ?? []).map((s) => s.id));
  for (const u of units)
    if (u.section && !sectionIds.has(u.section))
      throw new Error(`unit ${u.id}: unknown section "${u.section}" (declare it in course.yaml)`);

  for (const v of vocab) regAudio(v.audio, v.lemma);

  // Audio manifest: every referenced ref maps to a bundle-relative path.
  // Missing files are allowed (AUD-02 fallback fills them in later) but reported.
  const audio: Record<string, string> = {};
  const missing: string[] = [];
  for (const ref of [...audioRefs.keys()].sort()) {
    audio[ref] = `audio/${ref}.mp3`;
    if (!existsSync(join(audioDir, `${ref}.mp3`))) missing.push(ref);
  }

  // duplicate lesson/exercise id check
  const seen = new Set<string>();
  for (const u of units)
    for (const l of u.lessons) {
      if (seen.has(l.id)) throw new Error(`duplicate lesson id: ${l.id}`);
      seen.add(l.id);
    }

  const bundle: CourseBundle = {
    id: meta.id,
    baseLang: meta.base_lang,
    targetLang: meta.target_lang,
    version: meta.version,
    title: meta.title,
    units,
    sections: meta.sections,
    vocab: Object.fromEntries(vocab.map((v) => [v.id, v])),
    audio,
    audioTexts: Object.fromEntries([...audioRefs.entries()].sort()),
  };

  mkdirSync(outDir, { recursive: true });

  // The monolith stays for the mobile app, which ships the whole course on
  // device. Minified: pretty-printing doubled the bytes for no reader.
  const json = JSON.stringify(bundle);
  writeFileSync(join(outDir, `course_en_tl.json`), json);
  writeFileSync(join(outDir, `course_en_tl_v${meta.version}.json`), json);
  writeFileSync(
    join(outDir, "manifest.json"),
    JSON.stringify(
      { courseId: meta.id, version: meta.version, bundle: `course_en_tl_v${meta.version}.json`, audio },
      null,
      2,
    ),
  );

  /* ---- split artifacts for the web app (PERF-01) --------------------
   * The web app used to `import` the monolith, so every route shipped all
   * 239k exercises inside its JS bundle. It now fetches this tier instead:
   *
   *   index.json              sections only (~1 KB), always loaded
   *   sections/<id>.json      that section's unit stubs (~90 KB)
   *   units/<unitId>.json     one unit's lessons + exercises (~13 KB)
   *   lessonmap/<shard>.json  lessonId -> unitId (~60 KB), deep links only
   *
   * See the "Split bundle" block in @aral/core types for the shape of each.
   * ------------------------------------------------------------------ */
  const webDir = join(outDir, "web");
  rmSync(webDir, { recursive: true, force: true });
  for (const sub of ["units", "sections", "lessonmap"]) mkdirSync(join(webDir, sub), { recursive: true });

  // Which audio refs does a unit use? Each unit chunk carries the TTS text
  // for its own refs, so playing a clip mid-lesson costs no extra request.
  function unitAudioTexts(unit: Unit): Record<string, string | null> {
    const out: Record<string, string | null> = {};
    for (const lesson of unit.lessons)
      for (const ex of lesson.exercises)
        if (ex.audio && audioRefs.has(ex.audio)) out[ex.audio] = audioRefs.get(ex.audio) ?? null;
    return out;
  }

  // Unit ids become filenames and URL segments, so anything outside this set
  // could collide across units or escape the output directory.
  for (const u of units)
    if (!/^[a-zA-Z0-9._-]+$/.test(u.id) || u.id.startsWith("."))
      throw new Error(`unit ${u.id}: id must match [a-zA-Z0-9._-]+ (it is used as a filename)`);

  const UNGROUPED = "_ungrouped";
  const lessonMap = new Map<string, LessonMapShard>();
  const stubsBySection = new Map<string, UnitStub[]>();

  for (const unit of units) {
    const chunk: UnitChunk = { ...unit, audioTexts: unitAudioTexts(unit) };
    writeFileSync(join(webDir, "units", `${unit.id}.json`), JSON.stringify(chunk));

    for (const l of unit.lessons) {
      const shard = shardOf(l.id);
      if (!lessonMap.has(shard)) lessonMap.set(shard, {});
      lessonMap.get(shard)![l.id] = unit.id;
    }

    // A unit with no lessons has no first/last id and can never be entered;
    // it would also silently break the prefix reasoning, so reject it here.
    const first = unit.lessons[0];
    const last = unit.lessons[unit.lessons.length - 1];
    if (!first || !last) throw new Error(`unit ${unit.id}: has no lessons`);

    const key = unit.section ?? UNGROUPED;
    if (!stubsBySection.has(key)) stubsBySection.set(key, []);
    stubsBySection.get(key)!.push({
      id: unit.id,
      title: unit.title,
      lessonCount: unit.lessons.length,
      xp: unit.lessons.reduce((n, l) => n + l.xp, 0),
      firstLessonId: first.id,
      lastLessonId: last.id,
    });
  }

  // Declared sections keep course.yaml's order; an ungrouped bucket (only
  // possible when a unit omits `section`) is appended so nothing is lost.
  const sectionOrder: Section[] = [
    ...(meta.sections ?? []).filter((s) => stubsBySection.has(s.id)),
    ...(stubsBySection.has(UNGROUPED) ? [{ id: UNGROUPED, title: "More" }] : []),
  ];

  const sectionStubs: SectionStub[] = sectionOrder.map((section) => {
    const stubs = stubsBySection.get(section.id)!;
    writeFileSync(
      join(webDir, "sections", `${section.id}.json`),
      JSON.stringify({ id: section.id, units: stubs } satisfies SectionChunk),
    );
    return {
      ...section,
      unitCount: stubs.length,
      lessonCount: stubs.reduce((n, u) => n + u.lessonCount, 0),
      firstLessonId: stubs[0]!.firstLessonId,
      lastLessonId: stubs[stubs.length - 1]!.lastLessonId,
    };
  });

  for (const [shard, entries] of lessonMap)
    writeFileSync(join(webDir, "lessonmap", `${shard}.json`), JSON.stringify(entries));

  const index: CourseIndex = {
    id: meta.id,
    baseLang: meta.base_lang,
    targetLang: meta.target_lang,
    version: meta.version,
    title: meta.title,
    sections: sectionStubs,
    unitCount: units.length,
    lessonCount: sectionStubs.reduce((n, s) => n + s.lessonCount, 0),
  };
  writeFileSync(join(webDir, "index.json"), JSON.stringify(index));
  writeFileSync(join(webDir, "vocab.json"), JSON.stringify(bundle.vocab));

  // lessonId -> authored xp. The API validates client-claimed XP against this
  // and needs nothing else from the course, so it reads ~1 MB here instead of
  // parsing the 60 MB bundle into memory at startup (PERF-01).
  const lessonXpById: Record<string, number> = {};
  for (const u of units) for (const l of u.lessons) lessonXpById[l.id] = l.xp;
  writeFileSync(join(outDir, "lesson_xp.json"), JSON.stringify(lessonXpById));

  // Only refs with a real recording. Clients TTS everything else, so this
  // list saves them a 404 per fallback — and stays tiny while AUD-02 is
  // still filling the library in.
  const missingRefs = new Set(missing);
  const recorded = [...audioRefs.keys()].filter((ref) => !missingRefs.has(ref)).sort();
  writeFileSync(join(webDir, "recorded.json"), JSON.stringify(recorded));

  // ref -> spoken text, consumed by scripts/generate-audio.mjs (AUD-02)
  writeFileSync(
    join(outDir, "audio_texts.json"),
    JSON.stringify(Object.fromEntries([...audioRefs.entries()].sort()), null, 2),
  );

  const lessons = units.reduce((n, u) => n + u.lessons.length, 0);
  const exercises = units.reduce((n, u) => n + u.lessons.reduce((m, l) => m + l.exercises.length, 0), 0);
  console.log(
    `✓ compiled ${meta.id} v${meta.version}: ${units.length} units, ${lessons} lessons, ${exercises} exercises, ${byVocabId.size} vocab, ${audioRefs.size} audio refs`,
  );
  if (missing.length > 0)
    console.warn(`⚠ ${missing.length} audio refs have no recording yet (run scripts/generate-audio to fill with TTS)`);
}

main();
