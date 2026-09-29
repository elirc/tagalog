import * as FileSystem from "expo-file-system";
import {
  asAchievementUnit,
  currentSection,
  currentUnit,
  isFinished,
  nextLessonId,
  type AchievementCourseUnit,
  type CourseIndex,
  type Lesson,
  type LessonMapShard,
  type SectionChunk,
  type UnitChunk,
} from "@aral/core";
import { API_URL } from "./api";

/**
 * Content loading (PERF-01).
 *
 * The app used to `require("@aral/content/bundle")` — the whole compiled
 * course, 61 MB inside the binary — and walk `bundle.units` on every screen.
 * It now reads the same tier of chunks the web app does, served by the API
 * under /content/web (see the "Split bundle" block in @aral/core types):
 *
 *   index.json              sections only, ~1 KB
 *   sections/<id>.json      that section's unit stubs, ~90 KB
 *   units/<unitId>.json     one unit's lessons + exercises + audio text, ~14 KB
 *   lessonmap/<shard>.json  lessonId -> unitId, deep links only
 *   recorded.json           the audio refs that have a real recording
 *
 * Every loader memoizes its in-flight promise, so components mounting
 * together share one request and revisits are free. A *failed* load is not
 * memoized — the next attempt refetches.
 *
 * Offline (OFF-02/OFF-05): everything ever fetched is written to the document
 * directory and read back from there first. Chunks are immutable for a given
 * course version, so the cache key carries the version and a content release
 * simply misses instead of serving stale lessons.
 */

const BASE = `${API_URL}/content/web`;
const CACHE_DIR = `${FileSystem.documentDirectory}content/`;

/**
 * Cache file for a chunk. The tier has sub-directories but the cache is flat —
 * one directory to create, and `v<n>_` as a prefix makes pruning an old
 * version a filename test.
 */
function cacheFile(v: number, path: string): string {
  return `${CACHE_DIR}v${v}_${path.replace(/\//g, "_")}`;
}

let dirReady: Promise<void> | null = null;

function ensureDir(): Promise<void> {
  dirReady ??= FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true }).catch(() => {});
  return dirReady;
}

async function readCache(file: string): Promise<string | null> {
  try {
    const info = await FileSystem.getInfoAsync(file);
    if (!info.exists) return null;
    return await FileSystem.readAsStringAsync(file);
  } catch {
    return null; // unreadable cache is a miss, never an error
  }
}

async function writeCache(file: string, body: string): Promise<void> {
  try {
    await ensureDir();
    await FileSystem.writeAsStringAsync(file, body);
  } catch {
    // out of space or sandbox trouble — the app still works, just online
  }
}

async function fetchText(path: string): Promise<string> {
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`content: ${path} -> ${res.status}`);
  return await res.text();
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
 * A versioned chunk: cache first, network second.
 *
 * The web app is network-first and leans on the HTTP cache; React Native has
 * no dependable persistent one, and a chunk cannot change without the version
 * changing, so reading the device copy first is both correct and the only
 * thing that makes a second launch cheap.
 */
async function getChunk<T>(path: string): Promise<T> {
  const { version } = await loadIndex();
  const file = cacheFile(version, path);

  const cached = await readCache(file);
  if (cached !== null) {
    try {
      return JSON.parse(cached) as T;
    } catch {
      // truncated write from a killed app — fall through and refetch
    }
  }

  // `?v=` is what makes the response immutable-cacheable upstream; the API
  // ignores the value, it only has to differ across releases.
  const body = await fetchText(`${path}?v=${version}`);
  const parsed = JSON.parse(body) as T;
  void writeCache(file, body);
  return parsed;
}

const indexCache = new Map<string, Promise<CourseIndex>>();

/**
 * The index is the version pointer, so it is network-first with the cached
 * copy as the offline fallback. Fetched once per launch (OFF-04): a release
 * that lands mid-session is picked up on the next start rather than swapping
 * the course under someone who is mid-lesson.
 */
export function loadIndex(): Promise<CourseIndex> {
  return memo(indexCache, "index", async () => {
    const file = `${CACHE_DIR}index.json`;
    let body: string;
    try {
      body = await fetchText("index.json");
    } catch (err) {
      const cached = await readCache(file);
      if (cached === null) throw err;
      return JSON.parse(cached) as CourseIndex;
    }
    const index = JSON.parse(body) as CourseIndex;
    void writeCache(file, body).then(() => pruneOtherVersions(index.version));
    return index;
  });
}

/**
 * Drop chunks of every version but `keep`. Deliberately deferred until the new
 * index is cached and in use: until then the old chunks are the only offline
 * course the learner has.
 */
async function pruneOtherVersions(keep: number): Promise<void> {
  try {
    const names = await FileSystem.readDirectoryAsync(CACHE_DIR);
    for (const name of names) {
      if (name === "index.json" || name.startsWith(`v${keep}_`)) continue;
      await FileSystem.deleteAsync(CACHE_DIR + name, { idempotent: true }).catch(() => {});
    }
  } catch {
    // nothing cached yet, or the directory is unreadable — nothing to prune
  }
}

const sectionCache = new Map<string, Promise<SectionChunk>>();

export function loadSection(sectionId: string): Promise<SectionChunk> {
  return memo(sectionCache, sectionId, () =>
    getChunk<SectionChunk>(`sections/${encodeURIComponent(sectionId)}.json`),
  );
}

const unitCache = new Map<string, Promise<UnitChunk>>();

export function loadUnit(unitId: string): Promise<UnitChunk> {
  return memo(unitCache, unitId, () => getChunk<UnitChunk>(`units/${encodeURIComponent(unitId)}.json`));
}

const lessonMapCache = new Map<string, Promise<LessonMapShard>>();

/**
 * Must match `shardOf` in packages/content/src/compile.ts — the client
 * computes the shard name from the lesson id before fetching anything.
 */
function shardOf(lessonId: string): string {
  const c = lessonId[0]?.toLowerCase() ?? "";
  return /[a-z0-9]/.test(c) ? c : "_";
}

export function loadUnitIdForLesson(lessonId: string): Promise<string | null> {
  const shard = shardOf(lessonId);
  return memo(lessonMapCache, shard, () => getChunk<LessonMapShard>(`lessonmap/${shard}.json`)).then(
    (map) => map[lessonId] ?? null,
  );
}

const recordedCache = new Map<string, Promise<ReadonlySet<string>>>();

/**
 * The audio refs that actually have a recording. Everything else falls back to
 * device TTS, so knowing this up front avoids a 404 before every fallback.
 */
export function loadRecordedRefs(): Promise<ReadonlySet<string>> {
  return memo(recordedCache, "recorded", async () => {
    const refs = await getChunk<string[]>("recorded.json");
    return new Set(refs);
  });
}

/**
 * Resolve a lesson deep link: which unit holds it, the lesson itself, and
 * whether it is unlocked. Unlock needs the units *before* it in the same
 * section (from the section chunk) and the sections before that (from the
 * index) — never the whole course.
 *
 * The same two chunks also name the lesson after this one, so nothing has to
 * be fetched to answer "what's next" at the end of a lesson.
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
 * section chunk rather than a walk of all 5,230 units.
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

/** The current unit plus this many more are pulled down ahead of the learner. */
const PREFETCH_UNITS = 6;

/**
 * Warm the disk cache for the lessons just ahead of the learner.
 *
 * SPEC OFF-01 wanted the entire course on device after first login. At 5,230
 * units / ~60 MB of chunks (plus audio) that is no longer a download anyone
 * would sit through, and most of it is spaced-review material the learner may
 * never reach. So we guarantee the *near* future instead: the section they are
 * in and the next few units, which is what a commute's worth of play needs.
 * Anything further is fetched on demand and then kept.
 *
 * Runs sequentially and off the render path so it never competes with the
 * chunk the screen is actually waiting for, and stops at the first cancel.
 */
export function prefetchAhead(index: CourseIndex, completed: readonly string[]): () => void {
  let cancelled = false;

  void (async () => {
    try {
      const done = new Set(completed);
      const here = currentSection(index, done);
      if (!here || cancelled) return;

      const section = await loadSection(here.id);
      const from = currentUnit(section, done)?.index ?? 0;

      for (const stub of section.units.slice(from, from + PREFETCH_UNITS)) {
        if (cancelled) return;
        await loadUnit(stub.id).catch(() => null);
      }
    } catch {
      // offline, or the section is already gone from the course — the screens
      // surface their own errors; a warm cache is best-effort by definition
    }
  })();

  return () => {
    cancelled = true;
  };
}
