import { grade } from "./grading";
import type { SessionState } from "./session";
import type { Exercise } from "./types";

/**
 * "Worth another look" — the end-of-lesson recap.
 *
 * A wrong answer is re-queued, so the learner sees "Not quite" once and then
 * has to get it right; by the end of the lesson there is nothing left on
 * screen to say what tripped them up. The session records which exercises
 * were missed (SessionState.missed); this turns each one into the two lines a
 * recap row shows — what was asked, and the correct answer.
 */
export interface RecapItem {
  exerciseId: string;
  /** what the learner was asked, as plain text */
  prompt: string;
  /** the canonical correct answer, worded exactly as the feedback banner did */
  answer: string;
  /**
   * The exercise's audio ref, attached to whichever of the two lines carries
   * the target-language text, so a client can make just that one tappable to
   * hear. A `listen` prompt is the clip itself, and a `base_to_target`
   * translation is asked in the base language — in both the Tagalog is the
   * answer, everywhere else it is the prompt.
   */
  promptAudio?: string;
  answerAudio?: string;
}

/**
 * The canonical answer, taken from grading rather than restated here, so the
 * recap and the in-lesson "Correct answer:" line can never drift apart. What
 * we submit is irrelevant — only `correctAnswer` is read.
 */
function correctAnswerOf(exercise: Exercise): string {
  return grade(exercise, "").correctAnswer;
}

/** The recap row for one exercise. */
export function recapItem(exercise: Exercise): RecapItem {
  const base = { exerciseId: exercise.id, answer: correctAnswerOf(exercise) };

  switch (exercise.type) {
    case "choice":
      return { ...base, prompt: exercise.prompt, promptAudio: exercise.audio };
    case "translate_taps":
      return exercise.direction === "base_to_target"
        ? { ...base, prompt: exercise.prompt, answerAudio: exercise.audio }
        : { ...base, prompt: exercise.prompt, promptAudio: exercise.audio };
    case "fill_blank":
      // keep the "___" — the row should read as the sentence they were solving
      return { ...base, prompt: exercise.sentence, promptAudio: exercise.audio };
    case "listen":
      return { ...base, prompt: "Tap what you hear", answerAudio: exercise.audio };
    case "match_pairs":
      // this one is never re-queued (it reports a mistake count instead), so
      // there is no single right answer to show — give back the whole key
      return {
        ...base,
        prompt: "Match the pairs",
        answer: exercise.pairs.map((p) => `${p.left} = ${p.right}`).join(" · "),
      };
  }
}

/** Recap rows for this run's misses, in first-miss order; empty when perfect. */
export function sessionRecap(s: SessionState): RecapItem[] {
  const items: RecapItem[] = [];
  for (const i of s.missed) {
    const exercise = s.lesson.exercises[i];
    if (exercise) items.push(recapItem(exercise));
  }
  return items;
}
