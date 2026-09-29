import {
  asAchievementUnit,
  currentSection,
  isFinished,
  nextLessonId,
  type AchievementCourseUnit,
  type CourseIndex,
  type Lesson,
  type LessonMapShard,
  type SectionChunk,
  type UnitChunk,
  type VocabEntry,
} from "@aral/core";

/**
 * Content loading (PERF-01).
 *
 * The web app used to `import` the compiled course bundle, which put all
 * 239k exercises — ~60 MB — into the JS bundle of every route. The compiler
 * now emits a tier of chunks under `public/content` and we fetch only what a
 * screen needs (see the "Split bundle" block in @aral/core types):
 *
 *   index.json              sections only, ~1 KB
 *   sections/<id>.json      that section's unit stubs, ~90 KB
 *   units/<unitId>.json     one unit's lessons + exercises + audio text, ~13 KB
 *   lessonmap/<shard>.json  lessonId -> unitId, ~60 KB, deep links only
 *   vocab.json              the phrasebook, ~75 KB
 *
 * Every loader memoizes its in-flight promise, so components mounting
 * together share one request and revisits are free. A *failed* load is not
 * memoized — the next attempt refetches.
 */

const BASE = "/content";

/** Course version, learned from the index; stamps chunk URLs for caching. */
let version = 0;

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`content: ${path} -> ${res.status}`);
  return (await res.json()) as T;
}

/** Memoize a loader's promise under `key`, dropping it again on failure. */
function memo<T>(cache: Map<string, Promise<T>>, key: string, run: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit) return hit;
  const p = run().catch((err: unknown) => {
    cache.delete(key);
    throw err;
  });
  cache.set(key, p);
  return p;
}

/**
 * `?v=` lets chunks be cached immutably: a content release bumps the version
 * in course.yaml and every chunk URL changes with it. The index itself is
 * unversioned (it *is* the version) and revalidates on each load.
 */
function versioned(path: string): string {
  return `${path}?v=${version}`;
}

const indexCache = new Map<string, Promise<CourseIndex>>();

export function loadIndex(): Promise<CourseIndex> {
  return memo(indexCache, "index", async () => {
    const index = await getJson<CourseIndex>("index.json");
    version = index.version;
    return index;
  });
}

const sectionCache = new Map<string, Promise<SectionChunk>>();

export function loadSection(sectionId: string): Promise<SectionChunk> {
  return memo(sectionCache, sectionId, () =>
    getJson<SectionChunk>(versioned(`sections/${encodeURIComponent(sectionId)}.json`)),
  );
}

const allSectionsCache = new Map<string, Promise<SectionChunk[]>>();

/**
 * Every section chunk at once, in index order — ~8 × 90 KB. Only unit search
 * needs the whole course listing, so nothing calls this until someone types.
 * It goes through `loadSection`, so the sections already on screen cost no
 * second request and a later search is free.
 */
export function loadAllSections(index: CourseIndex): Promise<SectionChunk[]> {
  return memo(allSectionsCache, `all:${index.version}`, () =>
    Promise.all(index.sections.map((s) => loadSection(s.id))),
  );
}

const unitCache = new Map<string, Promise<UnitChunk>>();

export function loadUnit(unitId: string): Promise<UnitChunk> {
  return memo(unitCache, unitId, () =>
    getJson<UnitChunk>(versioned(`units/${encodeURIComponent(unitId)}.json`)),
  );
}

const lessonMapCache = new Map<string, Promise<LessonMapShard>>();

/**
 * Must match `shardOf` in packages/content/src/compile.ts — the web app
 * computes the shard name from the URL before fetching anything.
 */
function shardOf(lessonId: string): string {
  const c = lessonId[0]?.toLowerCase() ?? "";
  return /[a-z0-9]/.test(c) ? c : "_";
}

export function loadUnitIdForLesson(lessonId: string): Promise<string | null> {
  const shard = shardOf(lessonId);
  return memo(lessonMapCache, shard, () =>
    getJson<LessonMapShard>(versioned(`lessonmap/${shard}.json`)),
  ).then((map) => map[lessonId] ?? null);
}

const recordedCache = new Map<string, Promise<ReadonlySet<string>>>();

/**
 * The audio refs that actually have a recording. Everything else falls back
 * to device TTS, so knowing this up front avoids a 404 before every fallback.
 * Only recorded refs are listed, which today is a very short list.
 */
export function loadRecordedRefs(): Promise<ReadonlySet<string>> {
  return memo(recordedCache, "recorded", async () => {
    const refs = await getJson<string[]>(versioned("recorded.json"));
    return new Set(refs);
  });
}

const vocabCache = new Map<string, Promise<Record<string, VocabEntry>>>();

export function loadVocab(): Promise<Record<string, VocabEntry>> {
  return memo(vocabCache, "vocab", () =>
    getJson<Record<string, VocabEntry>>(versioned("vocab.json")),
  );
}

/**
 * Resolve a lesson deep link: which unit holds it, the lesson itself, and
 * whether it is unlocked. Unlock needs the units *before* it in the same
 * section (from the section chunk) and the sections before that (from the
 * index) — never the whole course.
 *
 * The same two chunks also name the lesson *after* this one, so the player is
 * handed `nextLessonId` up front and its completion screen never has to fetch
 * anything to offer "Next lesson".
 */
export async function resolveLesson(
  index: CourseIndex,
  lessonId: string,
  completed: readonly string[],
): Promise<
  | { status: "missing" }
  | { status: "locked" }
  | {
      status: "ok";
      lesson: Lesson;
      unit: UnitChunk;
      practice: boolean;
      achievementUnits: AchievementCourseUnit[];
      /** the lesson to go to next, or null at the end of the course */
      nextLessonId: string | null;
    }
> {
  const unitId = await loadUnitIdForLesson(lessonId);
  if (!unitId) return { status: "missing" };

  const unit = await loadUnit(unitId);
  const lessonIndex = unit.lessons.findIndex((l) => l.id === lessonId);
  if (lessonIndex < 0) return { status: "missing" };

  const done = new Set(completed);
  const earlierUnits: AchievementCourseUnit[] = [];

  // every earlier section must be finished
  const sectionIndex = index.sections.findIndex((s) => s.id === unit.section);
  for (const earlier of index.sections.slice(0, Math.max(sectionIndex, 0))) {
    if (!isFinished(earlier, done)) return { status: "locked" };
    earlierUnits.push(asAchievementUnit(earlier));
  }

  // …then every earlier unit in this section…
  let section: SectionChunk | null = null;
  if (sectionIndex >= 0) {
    section = await loadSection(index.sections[sectionIndex]!.id);
    const unitIndex = section.units.findIndex((u) => u.id === unitId);
    for (const earlier of section.units.slice(0, Math.max(unitIndex, 0))) {
      if (!isFinished(earlier, done)) return { status: "locked" };
      earlierUnits.push(asAchievementUnit(earlier));
    }
  }

  // …then every earlier lesson in this unit.
  for (const earlier of unit.lessons.slice(0, lessonIndex))
    if (!done.has(earlier.id)) return { status: "locked" };

  return {
    status: "ok",
    lesson: unit.lessons[lessonIndex]!,
    unit,
    practice: done.has(lessonId),
    achievementUnits: [...earlierUnits, { id: unit.id, lessons: unit.lessons }],
    nextLessonId: nextLessonId(index, section, unit, lessonId),
  };
}

/**
 * Enough of the course for `earnedAchievementIds` to answer "have you ever
 * finished a unit?" — every section before the current one, plus the units of
 * the current one. Any complete unit is necessarily in that set (progress is a
 * prefix), and each stands in as a one-lesson unit, so this costs a single
 * section chunk rather than a walk of all 4,945 units.
 */
export async function loadAchievementUnits(
  index: CourseIndex,
  done: ReadonlySet<string>,
): Promise<AchievementCourseUnit[]> {
  const here = currentSection(index, done);
  const earlier = index.sections.slice(
    0,
    here ? index.sections.findIndex((s) => s.id === here.id) : index.sections.length,
  );
  const units = here ? (await loadSection(here.id)).units : [];
  return [...earlier.map(asAchievementUnit), ...units.map(asAchievementUnit)];
}
