#!/usr/bin/env node
/**
 * Check that the split content tree the web app fetches is internally
 * consistent (PERF-01).
 *
 * The tiering trades one big file for ~5,000 small ones, and the client
 * reasons about progress from *stubs* rather than the lessons themselves.
 * That only works if the stubs agree with the chunks they summarise, so every
 * cross-file invariant the runtime depends on is asserted here:
 *
 *   - every section in the index has a chunk, and vice versa
 *   - every unit stub has a unit chunk with the same lessons
 *   - first/last lesson ids really are the unit's first and last lesson
 *   - a section's first/last lesson ids match its first and last unit
 *   - the lessonmap points every lesson at the unit that actually holds it
 *   - counts in the index add up
 *
 * Usage: node scripts/validate-web-chunks.mjs   (after `pnpm build`)
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "../dist/web");
const read = (...p) => JSON.parse(readFileSync(join(web, ...p), "utf8"));

if (!existsSync(web)) {
  console.error(`✗ ${web} is missing — run \`pnpm --filter @aral/content build\` first.`);
  process.exit(1);
}

const problems = [];
const fail = (msg) => problems.push(msg);

const index = read("index.json");
const sectionFiles = new Set(readdirSync(join(web, "sections")));
const unitFiles = new Set(readdirSync(join(web, "units")));

// --- sections -------------------------------------------------------------
if (index.sections.length === 0) fail("index has no sections");

let totalUnits = 0;
let totalLessons = 0;
const lessonOwner = new Map(); // lessonId -> unitId, rebuilt from the chunks

for (const stub of index.sections) {
  if (!sectionFiles.has(`${stub.id}.json`)) {
    fail(`section ${stub.id}: no sections/${stub.id}.json`);
    continue;
  }
  sectionFiles.delete(`${stub.id}.json`);

  const chunk = read("sections", `${stub.id}.json`);
  if (chunk.id !== stub.id) fail(`section ${stub.id}: chunk says id "${chunk.id}"`);
  if (chunk.units.length !== stub.unitCount)
    fail(`section ${stub.id}: unitCount ${stub.unitCount} but chunk has ${chunk.units.length}`);

  let sectionLessons = 0;
  for (const u of chunk.units) {
    if (!unitFiles.has(`${u.id}.json`)) {
      fail(`unit ${u.id}: no units/${u.id}.json`);
      continue;
    }
    unitFiles.delete(`${u.id}.json`);

    const unit = read("units", `${u.id}.json`);
    if (unit.section !== stub.id)
      fail(`unit ${u.id}: listed under ${stub.id} but chunk says section "${unit.section}"`);
    if (unit.lessons.length !== u.lessonCount)
      fail(`unit ${u.id}: lessonCount ${u.lessonCount} but chunk has ${unit.lessons.length}`);
    if (unit.lessons.length === 0) fail(`unit ${u.id}: has no lessons`);

    // the two ids the client's progress reasoning rests on
    const first = unit.lessons[0]?.id;
    const last = unit.lessons.at(-1)?.id;
    if (u.firstLessonId !== first)
      fail(`unit ${u.id}: firstLessonId "${u.firstLessonId}" but first lesson is "${first}"`);
    if (u.lastLessonId !== last)
      fail(`unit ${u.id}: lastLessonId "${u.lastLessonId}" but last lesson is "${last}"`);

    for (const l of unit.lessons) {
      if (lessonOwner.has(l.id))
        fail(`lesson ${l.id}: in both ${lessonOwner.get(l.id)} and ${u.id}`);
      lessonOwner.set(l.id, u.id);
      if (!l.exercises || l.exercises.length === 0) fail(`lesson ${l.id}: has no exercises`);
    }

    // every audio ref an exercise uses must have text in this unit's own map,
    // or playback has nothing to fall back to while recordings are missing
    for (const l of unit.lessons)
      for (const ex of l.exercises)
        if (ex.audio && !(ex.audio in unit.audioTexts))
          fail(`lesson ${l.id}: audio ref "${ex.audio}" missing from the unit's audioTexts`);

    sectionLessons += unit.lessons.length;
  }

  if (sectionLessons !== stub.lessonCount)
    fail(`section ${stub.id}: lessonCount ${stub.lessonCount} but units hold ${sectionLessons}`);
  if (chunk.units[0] && stub.firstLessonId !== chunk.units[0].firstLessonId)
    fail(`section ${stub.id}: firstLessonId does not match its first unit`);
  if (chunk.units.at(-1) && stub.lastLessonId !== chunk.units.at(-1).lastLessonId)
    fail(`section ${stub.id}: lastLessonId does not match its last unit`);

  totalUnits += chunk.units.length;
  totalLessons += sectionLessons;
}

for (const orphan of sectionFiles) fail(`sections/${orphan}: no section in the index refers to it`);
for (const orphan of unitFiles) fail(`units/${orphan}: no section chunk refers to it`);

// --- lessonmap ------------------------------------------------------------
const mapped = new Map();
for (const file of readdirSync(join(web, "lessonmap")))
  for (const [lessonId, unitId] of Object.entries(read("lessonmap", file))) {
    mapped.set(lessonId, unitId);
    // the client picks the shard from the lesson id alone, so a lesson filed
    // in the wrong shard is simply unreachable
    const expected = /[a-z0-9]/.test(lessonId[0]?.toLowerCase() ?? "")
      ? lessonId[0].toLowerCase()
      : "_";
    if (file !== `${expected}.json`) fail(`lesson ${lessonId}: filed in ${file}, expected ${expected}.json`);
  }

for (const [lessonId, unitId] of lessonOwner)
  if (mapped.get(lessonId) !== unitId)
    fail(`lesson ${lessonId}: lessonmap says "${mapped.get(lessonId) ?? "(absent)"}", chunks say "${unitId}"`);
for (const lessonId of mapped.keys())
  if (!lessonOwner.has(lessonId)) fail(`lesson ${lessonId}: in the lessonmap but in no unit`);

// --- totals ---------------------------------------------------------------
if (index.unitCount !== totalUnits) fail(`index unitCount ${index.unitCount} but found ${totalUnits}`);
if (index.lessonCount !== totalLessons)
  fail(`index lessonCount ${index.lessonCount} but found ${totalLessons}`);

// --- report ---------------------------------------------------------------
if (problems.length > 0) {
  const shown = problems.slice(0, 25);
  console.error(`✗ ${problems.length} problem(s) in dist/web:`);
  for (const p of shown) console.error(`  ${p}`);
  if (problems.length > shown.length) console.error(`  …and ${problems.length - shown.length} more`);
  process.exit(1);
}

console.log(
  `✓ dist/web v${index.version} consistent: ${index.sections.length} sections, ${totalUnits} units, ${totalLessons} lessons`,
);
