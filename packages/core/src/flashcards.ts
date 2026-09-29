import { seededShuffle } from "./shuffle";

/**
 * Phrasebook flashcard round: a pure, immutable state machine in the same
 * shape as the lesson session, so clients can drive it from a reducer. A card
 * the learner misses goes to the back of the queue and comes round again,
 * exactly like a wrong answer in a lesson.
 *
 * Generic over the card id so it carries no vocab types — the caller holds
 * the entries and looks each id up. Nothing here is persisted: a round earns
 * no XP and costs no hearts, it only lives as long as the screen.
 */

/** Cards per round unless the learner picks another size. */
export const DEFAULT_ROUND_SIZE = 20;

export interface FlashcardRound<Id = string> {
  /** the cards drawn for this round, in drill order */
  cards: Id[];
  /** cards still to answer; the head is the current card */
  queue: Id[];
  /** has the current card been flipped? */
  revealed: boolean;
  /** cards answered "got it", in the order they left the round */
  learned: Id[];
  /** cards that needed another look at least once */
  missed: Id[];
  done: boolean;
}

export type CardGrade = "got_it" | "again";

/** Draw a round of up to `size` cards from `ids`, shuffled by `seed`. */
export function startRound<Id>(
  ids: readonly Id[],
  seed: number,
  size: number = DEFAULT_ROUND_SIZE,
): FlashcardRound<Id> {
  const cards = seededShuffle(ids, seed).slice(0, Math.max(0, Math.floor(size)));
  return {
    cards,
    queue: [...cards],
    revealed: false,
    learned: [],
    missed: [],
    done: cards.length === 0,
  };
}

export function currentCard<Id>(r: FlashcardRound<Id>): Id | null {
  return r.queue[0] ?? null;
}

/** Flip the current card. Idempotent, so a second tap is harmless. */
export function revealCard<Id>(r: FlashcardRound<Id>): FlashcardRound<Id> {
  return r.done || r.revealed ? r : { ...r, revealed: true };
}

export function gradeCard<Id>(r: FlashcardRound<Id>, grade: CardGrade): FlashcardRound<Id> {
  const card = currentCard(r);
  if (r.done || card === null) return r;

  if (grade === "got_it") {
    const rest = r.queue.slice(1);
    return {
      ...r,
      queue: rest,
      revealed: false,
      learned: [...r.learned, card],
      done: rest.length === 0,
    };
  }

  const [head, ...rest] = r.queue;
  return {
    ...r,
    queue: [...rest, head!],
    revealed: false,
    // a card counts as missed once, however often it comes back
    missed: r.missed.includes(card) ? r.missed : [...r.missed, card],
  };
}

/** 0..1 — distinct cards cleared, for the progress bar. */
export function roundProgress<Id>(r: FlashcardRound<Id>): number {
  return r.cards.length === 0 ? 1 : r.learned.length / r.cards.length;
}

/**
 * Counts for the end-of-round summary ("18 first try, 2 needed another
 * look"). Only meaningful once the round is done — cards still in the queue
 * count as first-try until they are missed.
 */
export function roundCounts<Id>(r: FlashcardRound<Id>): {
  total: number;
  firstTry: number;
  missed: number;
} {
  return {
    total: r.cards.length,
    firstTry: r.cards.length - r.missed.length,
    missed: r.missed.length,
  };
}
