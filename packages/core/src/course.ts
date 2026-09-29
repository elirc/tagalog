import type { AchievementCourseUnit } from "./achievements";
import type { CourseIndex, SectionChunk, SectionStub, UnitStub } from "./types";

/**
 * Reasoning about course position from *stubs* (PERF-01).
 *
 * A client must never load all 4,945 units just to draw a progress bar, so
 * these functions answer "started?", "finished?" and "where am I?" from the
 * small index and section chunks alone.
 *
 * They all rest on one property of the course: a lesson unlocks only once
 * every earlier lesson is complete, so the set of completed lessons is a
 * *prefix* of course order. That makes a unit's last lesson a proxy for the
 * whole unit — if it is done, everything before it is too.
 *
 * Where progress is not a clean prefix (a bundle version that reordered
 * lessons, say), these degrade to "not finished" rather than reporting
 * completion the learner has not earned.
 */

/** A section or unit is finished once its last lesson is done. */
export function isFinished(stub: { lastLessonId: string }, done: ReadonlySet<string>): boolean {
  return done.has(stub.lastLessonId);
}

/** A section or unit is started once its first lesson is done. */
export function isStarted(stub: { firstLessonId: string }, done: ReadonlySet<string>): boolean {
  return done.has(stub.firstLessonId);
}

/**
 * The first section with work left in it. Returns the last section when the
 * whole course is finished (there is still somewhere to be), and null only
 * for a course with no sections at all.
 */
export function currentSection(index: CourseIndex, done: ReadonlySet<string>): SectionStub | null {
  return index.sections.find((s) => !isFinished(s, done)) ?? index.sections.at(-1) ?? null;
}

/** The first unit with work left in `section`, and its position in the list. */
export function currentUnit(
  section: SectionChunk,
  done: ReadonlySet<string>,
): { unit: UnitStub; index: number } | null {
  const index = section.units.findIndex((u) => !isFinished(u, done));
  if (index < 0) return null;
  return { unit: section.units[index]!, index };
}

/**
 * The lesson that follows `lessonId` in course order: the next lesson of this
 * unit, else the first lesson of the next unit in this section, else the first
 * lesson of the next section, else null (the course is over).
 *
 * This costs no extra fetch — the caller already holds the unit it is playing,
 * that unit's section chunk and the index, and a stub's `firstLessonId` is
 * exactly what saves us from loading the next unit just to name its opener.
 * `section` may be null for a unit that belongs to no section.
 */
export function nextLessonId(
  index: CourseIndex,
  section: SectionChunk | null,
  unit: { id: string; lessons: ReadonlyArray<{ id: string }> },
  lessonId: string,
): string | null {
  const lessonIndex = unit.lessons.findIndex((l) => l.id === lessonId);
  if (lessonIndex < 0) return null;

  const nextInUnit = unit.lessons[lessonIndex + 1];
  if (nextInUnit) return nextInUnit.id;

  // Past the end of the unit we have to know where the unit sits. A unit we
  // cannot place — no section, or not listed in the chunk we were handed —
  // stops here rather than guessing a "next" that may not follow it at all.
  if (!section) return null;
  const unitIndex = section.units.findIndex((u) => u.id === unit.id);
  if (unitIndex < 0) return null;

  const nextUnit = section.units[unitIndex + 1];
  if (nextUnit) return nextUnit.firstLessonId;

  const sectionIndex = index.sections.findIndex((s) => s.id === section.id);
  if (sectionIndex < 0) return null;
  return index.sections[sectionIndex + 1]?.firstLessonId ?? null;
}

/**
 * How many units of `sectionId` the learner has finished, for the section
 * tabs — without fetching a chunk per section.
 *
 * The prefix invariant does the work: a section before the learner is finished
 * outright, one after them is untouched, and only the section they are standing
 * in has to be counted unit by unit. `currentChunk` is that one section's chunk
 * (the map already holds it for the hero); until it arrives we return null
 * rather than a count we would have to guess at.
 */
export function sectionProgress(
  index: CourseIndex,
  sectionId: string,
  currentChunk: SectionChunk | null,
  done: ReadonlySet<string>,
): { finished: number; total: number } | null {
  const stub = index.sections.find((s) => s.id === sectionId);
  if (!stub) return null;
  const total = stub.unitCount;

  if (isFinished(stub, done)) return { finished: total, total };
  // Unfinished, so this is either the section the learner is in or a later one
  // — `currentSection` is by definition the first unfinished section.
  if (currentSection(index, done)?.id !== sectionId) return { finished: 0, total };
  if (!currentChunk || currentChunk.id !== sectionId) return null;
  return { finished: currentChunk.units.filter((u) => isFinished(u, done)).length, total };
}

/**
 * Stand in a finished section or unit for the achievement check that asks
 * whether *every* lesson of some unit is done. Under prefix ordering that is
 * equivalent to its last lesson being done, so a one-lesson placeholder gives
 * the same answer without fetching the real lesson list.
 */
export function asAchievementUnit(stub: {
  id: string;
  lastLessonId: string;
}): AchievementCourseUnit {
  return { id: stub.id, lessons: [{ id: stub.lastLessonId }] };
}
