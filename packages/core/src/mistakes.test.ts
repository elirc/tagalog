import { describe, expect, it } from "vitest";
import { mistakeLesson } from "./mistakes";
import { startSession, submitAnswer } from "./session";
import type { Lesson } from "./types";

const lesson: Lesson = {
  id: "l1",
  title: "Test",
  xp: 10,
  exercises: [
    { id: "a", type: "choice", prompt: "p1", answer: "yes", distractors: ["no"] },
    { id: "b", type: "choice", prompt: "p2", answer: "oo", distractors: ["hindi"] },
    { id: "c", type: "choice", prompt: "p3", answer: "salamat", distractors: ["walang"] },
  ],
};

describe("mistake lesson", () => {
  it("has nothing to practice after a perfect run", () => {
    let s = startSession(lesson);
    ({ state: s } = submitAnswer(s, "yes"));
    ({ state: s } = submitAnswer(s, "oo"));
    ({ state: s } = submitAnswer(s, "salamat"));
    expect(s.done).toBe(true);
    expect(mistakeLesson(s)).toBeNull();
  });

  it("is null while the session is still running", () => {
    let s = startSession(lesson);
    ({ state: s } = submitAnswer(s, "no")); // missed, but the run is not over
    expect(s.missed).toEqual([0]);
    expect(mistakeLesson(s)).toBeNull();
  });

  it("holds one entry per distinct miss, in first-miss order", () => {
    let s = startSession(lesson);
    ({ state: s } = submitAnswer(s, "hindi")); // "a" wrong -> requeued last
    ({ state: s } = submitAnswer(s, "oo")); // "b" right
    ({ state: s } = submitAnswer(s, "walang")); // "c" wrong -> requeued last
    ({ state: s } = submitAnswer(s, "no")); // "a" wrong a second time
    ({ state: s } = submitAnswer(s, "salamat")); // "c" right
    ({ state: s } = submitAnswer(s, "yes")); // "a" right
    expect(s.done).toBe(true);
    expect(s.mistakes).toBe(3);

    const drill = mistakeLesson(s)!;
    expect(drill.exercises.map((e) => e.id)).toEqual(["a", "c"]);
  });

  it("is a throwaway lesson worth no XP, carrying the exercises by reference", () => {
    let s = startSession(lesson);
    ({ state: s } = submitAnswer(s, "no"));
    ({ state: s } = submitAnswer(s, "oo"));
    ({ state: s } = submitAnswer(s, "salamat"));
    ({ state: s } = submitAnswer(s, "yes"));

    const drill = mistakeLesson(s)!;
    expect(drill.id).toBe("l1-mistakes");
    expect(drill.title).toBe("Mistakes");
    expect(drill.xp).toBe(0);
    // same objects, so ids (and the views keyed on them) stay stable
    expect(drill.exercises[0]).toBe(lesson.exercises[0]);
  });

  it("includes a match_pairs slip, which is never re-queued in the lesson", () => {
    const l: Lesson = {
      id: "l2",
      title: "Match",
      xp: 10,
      exercises: [{ id: "m", type: "match_pairs", pairs: [{ left: "aso", right: "dog" }] }],
    };
    const s = submitAnswer(startSession(l), "", 2).state;
    expect(mistakeLesson(s)?.exercises.map((e) => e.id)).toEqual(["m"]);

    // a clean match leaves nothing to drill
    expect(mistakeLesson(submitAnswer(startSession(l), "", 0).state)).toBeNull();
  });

  it("can be played by startSession unchanged", () => {
    let s = startSession(lesson);
    ({ state: s } = submitAnswer(s, "hindi")); // "a" wrong
    ({ state: s } = submitAnswer(s, "hindi")); // "b" wrong
    ({ state: s } = submitAnswer(s, "salamat")); // "c" right
    ({ state: s } = submitAnswer(s, "yes"));
    ({ state: s } = submitAnswer(s, "oo"));
    expect(s.missed).toEqual([0, 1]);

    let drill = startSession(mistakeLesson(s)!);
    expect(drill.queue.length).toBe(s.missed.length);
    expect(drill.done).toBe(false);
    ({ state: drill } = submitAnswer(drill, "yes"));
    ({ state: drill } = submitAnswer(drill, "oo"));
    expect(drill.done).toBe(true);
    expect(drill.mistakes).toBe(0);
  });
});
