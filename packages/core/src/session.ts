import { grade, type UserAnswer } from "./grading";
import type { Exercise, Lesson } from "./types";

/**
 * Lesson session state machine, pure and immutable so both clients can drive
 * it from a reducer. Wrong answers re-queue the exercise at the end (Duolingo
 * style) until answered correctly; each wrong answer counts one mistake.
 */
export interface SessionState {
  lesson: Lesson;
  /** indices into lesson.exercises still to be answered; head is current */
  queue: number[];
  /** distinct exercises solved (for the progress bar) */
  solved: number;
  mistakes: number;
  /**
   * indices of the distinct exercises got wrong at least once this run, in
   * first-miss order — the end-of-lesson recap (see recap.ts). An exercise
   * missed twice appears once; a perfect run leaves this empty.
   */
  missed: number[];
  done: boolean;
}

export interface AnswerOutcome {
  state: SessionState;
  correct: boolean;
  correctAnswer: string;
}

export function startSession(lesson: Lesson): SessionState {
  return {
    lesson,
    queue: lesson.exercises.map((_, i) => i),
    solved: 0,
    mistakes: 0,
    missed: [],
    done: lesson.exercises.length === 0,
  };
}

/** Append an index to the miss list unless it is already there. */
function withMiss(missed: number[], index: number): number[] {
  return missed.includes(index) ? missed : [...missed, index];
}

export function currentExercise(s: SessionState): Exercise | null {
  const idx = s.queue[0];
  return idx === undefined ? null : (s.lesson.exercises[idx] ?? null);
}

/**
 * Submit an answer for the current exercise.
 * For match_pairs, pass the number of wrong pairings as `matchMistakes`
 * (the exercise itself always completes; mistakes still cost hearts).
 */
export function submitAnswer(
  s: SessionState,
  answer: UserAnswer,
  matchMistakes = 0,
): AnswerOutcome {
  const ex = currentExercise(s);
  if (!ex || s.done) return { state: s, correct: false, correctAnswer: "" };

  if (ex.type === "match_pairs") {
    const [head, ...rest] = s.queue;
    return {
      state: {
        ...s,
        queue: rest,
        solved: s.solved + 1,
        mistakes: s.mistakes + matchMistakes,
        // it never re-queues, so any slip is the only chance to recap it
        missed: matchMistakes > 0 ? withMiss(s.missed, head!) : s.missed,
        done: rest.length === 0,
      },
      correct: matchMistakes === 0,
      correctAnswer: "",
    };
  }

  const result = grade(ex, answer);
  if (result.correct) {
    const rest = s.queue.slice(1);
    return {
      state: { ...s, queue: rest, solved: s.solved + 1, done: rest.length === 0 },
      correct: true,
      correctAnswer: result.correctAnswer,
    };
  }
  // wrong: move to the back of the queue to retry later
  const [head, ...rest] = s.queue;
  return {
    state: {
      ...s,
      queue: [...rest, head!],
      mistakes: s.mistakes + 1,
      missed: withMiss(s.missed, head!),
    },
    correct: false,
    correctAnswer: result.correctAnswer,
  };
}

export function sessionProgress(s: SessionState): number {
  const total = s.lesson.exercises.length;
  return total === 0 ? 1 : s.solved / total;
}

export function isPerfect(s: SessionState): boolean {
  return s.done && s.mistakes === 0;
}
