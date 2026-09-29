import { describe, expect, it } from "vitest";
import { recapItem, sessionRecap } from "./recap";
import { startSession, submitAnswer, type SessionState } from "./session";
import type { Exercise, Lesson } from "./types";

const exercises: Exercise[] = [
  { id: "c", type: "choice", prompt: "dog?", answer: "aso", distractors: ["pusa"], audio: "a_aso" },
  {
    id: "t",
    type: "translate_taps",
    direction: "base_to_target",
    prompt: "Good morning",
    answer: "Magandang umaga",
    wordBank: ["Magandang", "umaga", "gabi"],
    audio: "a_umaga",
  },
  {
    id: "t2",
    type: "translate_taps",
    direction: "target_to_base",
    prompt: "Salamat",
    answer: "Thank you",
    wordBank: ["Thank", "you"],
    audio: "a_salamat",
  },
  { id: "l", type: "listen", audio: "a_kumusta", answer: "Kumusta ka", wordBank: ["Kumusta", "ka"] },
  { id: "f", type: "fill_blank", sentence: "Ako ay ___ .", answer: "masaya", options: ["masaya", "malungkot"] },
  { id: "m", type: "match_pairs", pairs: [{ left: "aso", right: "dog" }, { left: "pusa", right: "cat" }] },
];

const lesson: Lesson = { id: "l1", title: "Test", xp: 10, exercises };

const byId = (id: string) => exercises.find((e) => e.id === id)!;

describe("recapItem", () => {
  it("shows the prompt and the graded answer for a choice", () => {
    expect(recapItem(byId("c"))).toEqual({
      exerciseId: "c",
      prompt: "dog?",
      answer: "aso",
      promptAudio: "a_aso",
    });
  });

  it("attaches the audio to whichever side is the Tagalog", () => {
    expect(recapItem(byId("t"))).toEqual({
      exerciseId: "t",
      prompt: "Good morning",
      answer: "Magandang umaga",
      answerAudio: "a_umaga",
    });
    expect(recapItem(byId("t2"))).toEqual({
      exerciseId: "t2",
      prompt: "Salamat",
      answer: "Thank you",
      promptAudio: "a_salamat",
    });
    expect(recapItem(byId("l"))).toEqual({
      exerciseId: "l",
      prompt: "Tap what you hear",
      answer: "Kumusta ka",
      answerAudio: "a_kumusta",
    });
  });

  it("keeps the blank in a fill_blank sentence", () => {
    expect(recapItem(byId("f"))).toEqual({
      exerciseId: "f",
      prompt: "Ako ay ___ .",
      answer: "masaya",
      promptAudio: undefined,
    });
  });

  it("gives back the whole key for match_pairs, which has no single answer", () => {
    expect(recapItem(byId("m"))).toEqual({
      exerciseId: "m",
      prompt: "Match the pairs",
      answer: "aso = dog · pusa = cat",
    });
  });
});

describe("sessionRecap", () => {
  /** answer every exercise correctly except the ids in `wrong` (once each). */
  function play(wrong: string[]): SessionState {
    let s = startSession(lesson);
    const missedOnce = new Set<string>();
    for (let guard = 0; guard < 50 && !s.done; guard++) {
      const ex = s.lesson.exercises[s.queue[0]!]!;
      if (wrong.includes(ex.id) && !missedOnce.has(ex.id)) {
        missedOnce.add(ex.id);
        ({ state: s } = submitAnswer(s, "definitely not it", ex.type === "match_pairs" ? 1 : 0));
      } else {
        ({ state: s } = submitAnswer(s, ex.type === "match_pairs" ? "" : correctFor(ex)));
      }
    }
    return s;
  }

  function correctFor(ex: Exercise): string {
    return ex.type === "match_pairs" ? "" : ex.answer;
  }

  it("is empty after a perfect run", () => {
    expect(sessionRecap(play([]))).toEqual([]);
  });

  it("lists the missed exercises in first-miss order", () => {
    const s = play(["f", "c"]);
    // "c" is asked before "f", so it is missed first
    expect(sessionRecap(s).map((r) => r.exerciseId)).toEqual(["c", "f"]);
  });

  it("lists an exercise missed twice only once", () => {
    let s = startSession(lesson);
    ({ state: s } = submitAnswer(s, "pusa")); // "c" wrong, back of the queue
    while (s.lesson.exercises[s.queue[0]!]!.id !== "c") {
      const ex = s.lesson.exercises[s.queue[0]!]!;
      ({ state: s } = submitAnswer(s, correctFor(ex)));
    }
    ({ state: s } = submitAnswer(s, "pusa")); // "c" wrong again
    expect(s.mistakes).toBe(2);
    expect(sessionRecap(s).map((r) => r.exerciseId)).toEqual(["c"]);
  });

  it("recaps a match_pairs exercise the learner slipped on", () => {
    const s = play(["m"]);
    expect(sessionRecap(s).map((r) => r.exerciseId)).toEqual(["m"]);
    expect(sessionRecap(s)[0]!.answer).toBe("aso = dog · pusa = cat");
  });
});
