import { describe, expect, it } from "vitest";
import { isReviewLesson, pickPracticeLesson } from "./practice";

/** `n` completed lessons in completion order, oldest first. */
const lessons = (n: number) => Array.from({ length: n }, (_, i) => `lesson-${i + 1}`);

describe("isReviewLesson", () => {
  it("recognises generated review passes", () => {
    expect(isReviewLesson("greetings-1-review-01")).toBe(true);
    expect(isReviewLesson("greetings-1-review-12")).toBe(true);
    expect(isReviewLesson("greetings-1")).toBe(false);
    expect(isReviewLesson("review-01-greetings")).toBe(false);
  });
});

describe("pickPracticeLesson", () => {
  it("has nothing to offer before the first completion", () => {
    expect(pickPracticeLesson([], "2026-09-21")).toBeNull();
  });

  it("offers the only completed lesson", () => {
    expect(pickPracticeLesson(["greetings-1"], "2026-09-21")).toBe("greetings-1");
  });

  it("is stable for the same state and seed", () => {
    const done = lessons(40);
    const first = pickPracticeLesson(done, "2026-09-21");
    for (let i = 0; i < 5; i++) expect(pickPracticeLesson(done, "2026-09-21")).toBe(first);
  });

  it("always picks something the learner has completed", () => {
    const done = lessons(25);
    for (let d = 1; d <= 28; d++) {
      const pick = pickPracticeLesson(done, `2026-02-${String(d).padStart(2, "0")}`);
      expect(done).toContain(pick);
    }
  });

  it("varies from day to day", () => {
    const done = lessons(30);
    const picks = new Set(
      Array.from({ length: 28 }, (_, i) =>
        pickPracticeLesson(done, `2026-02-${String(i + 1).padStart(2, "0")}`),
      ),
    );
    expect(picks.size).toBeGreaterThan(5);
  });

  it("re-rolls when a new lesson is completed on the same day", () => {
    const picks = new Set(
      Array.from({ length: 20 }, (_, i) => pickPracticeLesson(lessons(20 + i), "2026-09-21")),
    );
    expect(picks.size).toBeGreaterThan(5);
  });

  it("favours lessons completed long ago over ones just finished", () => {
    const n = 20;
    const done = lessons(n);
    const days = Array.from({ length: 200 }, (_, i) => `seed-${i}`);
    const picks = days.map((d) => done.indexOf(pickPracticeLesson(done, d)!));
    const olderHalf = picks.filter((i) => i < n / 2).length;
    // triangular weights put 3/4 of the mass in the older half
    expect(olderHalf / picks.length).toBeGreaterThan(0.6);
    // and the freshest completion is all but never the suggestion
    expect(picks.filter((i) => i === n - 1).length).toBeLessThan(picks.length / 10);
  });

  it("spreads over the whole history rather than always the oldest", () => {
    const done = lessons(20);
    const picks = new Set(
      Array.from({ length: 200 }, (_, i) => pickPracticeLesson(done, `seed-${i}`)),
    );
    expect(picks.size).toBeGreaterThan(10);
  });

  it("skips generated review passes while base lessons are available", () => {
    const done = [
      "greetings-1",
      "greetings-2",
      ...Array.from({ length: 50 }, (_, i) => `greetings-1-review-${String(i + 1).padStart(2, "0")}`),
    ];
    for (let i = 0; i < 30; i++) {
      expect(pickPracticeLesson(done, `seed-${i}`)).not.toMatch(/-review-/);
    }
  });

  it("falls back to review passes when there is nothing else", () => {
    const done = ["greetings-1-review-01", "greetings-2-review-01"];
    expect(done).toContain(pickPracticeLesson(done, "2026-09-21"));
  });
});
