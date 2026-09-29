import { stringSeed } from "./shuffle";

/**
 * Which completed lesson to offer as one-tap practice.
 *
 * A practice replay costs no hearts and refills one, but the only way to
 * reach one today is to hunt for a ★ lesson on the course map. Picking one
 * has to work from what the progress stream actually knows: completions are
 * folded in `occurredAt` order, so `UserProgress.completedLessonIds` is in
 * completion order, oldest first — and that is the *only* recency signal,
 * there is no per-lesson timestamp (adding one would mean a new event type).
 *
 * That ordering is enough for a light spaced-review flavour: weight each
 * completed lesson by how long ago it was finished and draw one. The draw is
 * seeded by the caller (a day key) rather than reaching for Date.now() or
 * Math.random(), so the same state picks the same lesson on every re-render
 * and a new one tomorrow. The completion count goes into the seed too, so
 * finishing a lesson re-rolls the suggestion.
 */

/** Generated spaced-review passes are named `<base lesson id>-review-NN`. */
const REVIEW_SUFFIX = /-review-\d+$/;

export function isReviewLesson(lessonId: string): boolean {
  return REVIEW_SUFFIX.test(lessonId);
}

/**
 * Nine in ten units are generated review passes, and a review pass is by
 * construction already a re-drill of its base lesson — so practice is offered
 * from the base lessons, which still spread across the whole course. Only a
 * learner who somehow has nothing else falls back to the review passes.
 */
function practicePool(completedLessonIds: readonly string[]): readonly string[] {
  const base = completedLessonIds.filter((id) => !isReviewLesson(id));
  return base.length > 0 ? base : completedLessonIds;
}

/**
 * A deterministic fraction in [0, 1) from a seed string, using the same tiny
 * LCG as `seededShuffle`. Two steps, because day keys differ by one character
 * and a single step keeps such neighbours close together.
 */
function fraction(text: string): number {
  let s = stringSeed(text) % 233280;
  s = (s * 9301 + 49297) % 233280;
  s = (s * 9301 + 49297) % 233280;
  return s / 233280;
}

/**
 * Pick a completed lesson to practice, or null when there is nothing to
 * replay yet. `seed` is any stable string for the pick — callers pass the
 * local day key so the suggestion changes once a day.
 */
export function pickPracticeLesson(
  completedLessonIds: readonly string[],
  seed: string,
): string | null {
  const pool = practicePool(completedLessonIds);
  const n = pool.length;
  if (n === 0) return null;
  if (n === 1) return pool[0]!;

  // Triangular weights: the oldest completion is worth n tickets and the
  // newest 1, so a lesson just finished is the least likely to come back.
  const total = (n * (n + 1)) / 2;
  let ticket = Math.floor(fraction(`${seed}#${completedLessonIds.length}`) * total);
  for (let i = 0; i < n; i++) {
    ticket -= n - i;
    if (ticket < 0) return pool[i]!;
  }
  return pool[n - 1]!; // unreachable (fraction < 1), but keeps the return total
}
