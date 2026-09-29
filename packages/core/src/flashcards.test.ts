import { describe, expect, it } from "vitest";
import {
  currentCard,
  DEFAULT_ROUND_SIZE,
  gradeCard,
  revealCard,
  roundCounts,
  roundProgress,
  startRound,
  type FlashcardRound,
} from "./flashcards";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `w${i + 1}`);

/** Answer every card "got it" until the round is done (max 200 steps). */
function clear(round: FlashcardRound<string>): FlashcardRound<string> {
  let r = round;
  for (let i = 0; i < 200 && !r.done; i++) r = gradeCard(revealCard(r), "got_it");
  return r;
}

describe("startRound", () => {
  it("caps the round at the requested size", () => {
    const r = startRound(ids(100), 1, 10);
    expect(r.cards).toHaveLength(10);
    expect(r.queue).toEqual(r.cards);
    expect(r.done).toBe(false);
  });

  it("defaults to DEFAULT_ROUND_SIZE and takes everything when the pool is smaller", () => {
    expect(startRound(ids(100), 1).cards).toHaveLength(DEFAULT_ROUND_SIZE);
    expect(startRound(ids(6), 1, 20).cards).toHaveLength(6);
  });

  it("draws the same cards for the same seed and different ones for another", () => {
    expect(startRound(ids(50), 7, 10).cards).toEqual(startRound(ids(50), 7, 10).cards);
    expect(startRound(ids(50), 7, 10).cards).not.toEqual(startRound(ids(50), 8, 10).cards);
  });

  it("draws only cards from the pool, without repeats", () => {
    const pool = ids(30);
    const { cards } = startRound(pool, 3, 20);
    expect(new Set(cards).size).toBe(cards.length);
    for (const c of cards) expect(pool).toContain(c);
  });

  it("is done immediately for an empty pool", () => {
    const r = startRound<string>([], 1);
    expect(r.done).toBe(true);
    expect(currentCard(r)).toBeNull();
    expect(roundProgress(r)).toBe(1);
  });
});

describe("revealCard", () => {
  it("flips the card and is idempotent", () => {
    const r = revealCard(startRound(ids(5), 1));
    expect(r.revealed).toBe(true);
    expect(revealCard(r)).toBe(r);
  });
});

describe("gradeCard", () => {
  it("retires a card answered 'got it'", () => {
    const start = startRound(ids(5), 1, 3);
    const card = currentCard(start)!;
    const r = gradeCard(revealCard(start), "got_it");
    expect(r.queue).toHaveLength(2);
    expect(r.queue).not.toContain(card);
    expect(r.learned).toEqual([card]);
    expect(r.revealed).toBe(false);
  });

  it("sends a card answered 'again' to the back of the round", () => {
    const start = startRound(ids(5), 1, 3);
    const card = currentCard(start)!;
    const r = gradeCard(revealCard(start), "again");
    expect(r.queue).toHaveLength(3);
    expect(r.queue.at(-1)).toBe(card);
    expect(currentCard(r)).not.toBe(card);
    expect(r.missed).toEqual([card]);
    expect(r.learned).toEqual([]);
    expect(r.done).toBe(false);
  });

  it("counts a card as missed once however often it comes back", () => {
    let r = startRound(ids(1), 1, 1);
    const card = currentCard(r)!;
    r = gradeCard(revealCard(r), "again");
    r = gradeCard(revealCard(r), "again");
    expect(r.missed).toEqual([card]);
    expect(currentCard(r)).toBe(card); // a one-card round comes straight back
  });

  it("leaves the round untouched once it is done", () => {
    const done = clear(startRound(ids(4), 1, 4));
    expect(done.done).toBe(true);
    expect(gradeCard(done, "got_it")).toBe(done);
    expect(revealCard(done)).toBe(done);
  });

  it("does not mutate the state it is given", () => {
    const start = startRound(ids(5), 1, 3);
    const snapshot = JSON.parse(JSON.stringify(start)) as FlashcardRound<string>;
    gradeCard(gradeCard(revealCard(start), "again"), "got_it");
    expect(start).toEqual(snapshot);
  });

  it("finishes only when every card has been cleared", () => {
    let r = startRound(ids(8), 2, 5);
    r = gradeCard(revealCard(r), "again");
    r = clear(r);
    expect(r.done).toBe(true);
    expect(r.queue).toEqual([]);
    expect(new Set(r.learned)).toEqual(new Set(r.cards));
  });
});

describe("roundProgress and roundCounts", () => {
  it("tracks distinct cards cleared", () => {
    let r = startRound(ids(4), 1, 4);
    expect(roundProgress(r)).toBe(0);
    r = gradeCard(revealCard(r), "got_it");
    expect(roundProgress(r)).toBe(0.25);
    r = gradeCard(revealCard(r), "again"); // a miss is not progress
    expect(roundProgress(r)).toBe(0.25);
    expect(roundProgress(clear(r))).toBe(1);
  });

  it("summarises first-try cards against the ones needing another look", () => {
    let r = startRound(ids(10), 5, 10);
    r = gradeCard(revealCard(r), "again");
    r = gradeCard(revealCard(r), "again");
    r = clear(r);
    expect(roundCounts(r)).toEqual({ total: 10, firstTry: 8, missed: 2 });
  });
});
