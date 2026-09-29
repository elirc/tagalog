import type { SessionState } from "./session";
import type { Exercise, Lesson } from "./types";

/**
 * "Practice these" — a no-stakes replay of the exercises missed this run.
 *
 * The recap (recap.ts) tells the learner *what* tripped them up; this gives
 * them a second go at it. Rather than a second state machine, it derives a
 * throwaway `Lesson` from the misses so the existing `startSession` /
 * `submitAnswer` loop runs it unchanged — including the re-queue-on-wrong
 * behaviour, which is exactly what a drill wants.
 *
 * `xp: 0` because the round is worth nothing: the lesson's XP was already
 * awarded by the completion it follows, and clients must not send a second
 * `lesson_completed` for this derived id (it is not a real course lesson).
 *
 * The exercises are the *same objects* as the lesson's, not clones: they are
 * immutable content, and sharing them keeps the ids stable. Stable ids are
 * fine for the web views' `key`s — LessonPlayer keys on
 * `${exercise.id}-${attempt}`, and `attempt` increments on every advance, so
 * an exercise carried into the mistakes round still remounts.
 */
export function mistakeLesson(state: SessionState): Lesson | null {
  if (!state.done) return null;

  const exercises: Exercise[] = [];
  for (const i of state.missed) {
    const exercise = state.lesson.exercises[i];
    if (exercise) exercises.push(exercise);
  }
  if (exercises.length === 0) return null;

  return {
    id: `${state.lesson.id}-mistakes`,
    title: "Mistakes",
    xp: 0,
    exercises,
  };
}
