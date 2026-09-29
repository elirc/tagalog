import { describe, expect, it } from "vitest";
import {
  asAchievementUnit,
  currentSection,
  currentUnit,
  isFinished,
  isStarted,
  nextLessonId,
  sectionProgress,
} from "./course";
import { earnedAchievementIds } from "./achievements";
import type { CourseIndex, SectionChunk, SectionStub, UnitStub } from "./types";

function unit(id: string, first: string, last: string, lessonCount = 3): UnitStub {
  return { id, title: id, lessonCount, xp: lessonCount * 10, firstLessonId: first, lastLessonId: last };
}

function section(id: string, first: string, last: string, unitCount = 2): SectionStub {
  return {
    id,
    title: id,
    unitCount,
    lessonCount: unitCount * 3,
    firstLessonId: first,
    lastLessonId: last,
  };
}

/** two sections of two units of three lessons: a1..a3 b1..b3 | c1..c3 d1..d3 */
const index: CourseIndex = {
  id: "en-tl",
  baseLang: "en",
  targetLang: "tl",
  version: 5,
  title: "Aral",
  sections: [section("s1", "a1", "b3"), section("s2", "c1", "d3")],
  unitCount: 4,
  lessonCount: 12,
};

const s1: SectionChunk = { id: "s1", units: [unit("a", "a1", "a3"), unit("b", "b1", "b3")] };
const s2: SectionChunk = { id: "s2", units: [unit("c", "c1", "c3"), unit("d", "d1", "d3")] };

const done = (...ids: string[]) => new Set(ids);

describe("isStarted / isFinished", () => {
  it("reads a unit's state from its first and last lesson", () => {
    const a = s1.units[0]!;
    expect(isStarted(a, done())).toBe(false);
    expect(isFinished(a, done())).toBe(false);

    expect(isStarted(a, done("a1"))).toBe(true);
    expect(isFinished(a, done("a1"))).toBe(false);

    expect(isFinished(a, done("a1", "a2", "a3"))).toBe(true);
  });

  it("treats a section the same way, spanning its units", () => {
    expect(isStarted(index.sections[0]!, done("a1"))).toBe(true);
    expect(isFinished(index.sections[0]!, done("a1", "a2", "a3", "b1", "b2"))).toBe(false);
    expect(isFinished(index.sections[0]!, done("a1", "a2", "a3", "b1", "b2", "b3"))).toBe(true);
  });
});

describe("currentSection", () => {
  it("is the first section with work left", () => {
    expect(currentSection(index, done())?.id).toBe("s1");
    expect(currentSection(index, done("a1", "a2", "a3"))?.id).toBe("s1");
  });

  it("moves on once a section's last lesson is done", () => {
    expect(currentSection(index, done("a3", "b3"))?.id).toBe("s2");
  });

  it("stays on the last section when the course is finished", () => {
    expect(currentSection(index, done("b3", "d3"))?.id).toBe("s2");
  });

  it("is null only when a course has no sections", () => {
    expect(currentSection({ ...index, sections: [] }, done())).toBeNull();
  });
});

describe("currentUnit", () => {
  it("is the first unfinished unit, with its position", () => {
    expect(currentUnit(s1, done())).toEqual({ unit: s1.units[0], index: 0 });
    expect(currentUnit(s1, done("a3"))).toEqual({ unit: s1.units[1], index: 1 });
  });

  it("is null when every unit in the section is finished", () => {
    expect(currentUnit(s1, done("a3", "b3"))).toBeNull();
  });
});

describe("nextLessonId", () => {
  /** the unit chunk shape the caller already has in hand while playing */
  const chunk = (id: string, lessonIds: string[]) => ({ id, lessons: lessonIds.map((l) => ({ id: l })) });

  const unitA = chunk("a", ["a1", "a2", "a3"]);
  const unitB = chunk("b", ["b1", "b2", "b3"]);
  const unitD = chunk("d", ["d1", "d2", "d3"]);

  it("is the next lesson of the same unit", () => {
    expect(nextLessonId(index, s1, unitA, "a1")).toBe("a2");
    expect(nextLessonId(index, s1, unitA, "a2")).toBe("a3");
  });

  it("crosses into the next unit of the section without its lesson list", () => {
    expect(nextLessonId(index, s1, unitA, "a3")).toBe("b1");
  });

  it("crosses into the next section after its last unit", () => {
    expect(nextLessonId(index, s1, unitB, "b3")).toBe("c1");
  });

  it("is null at the end of the course", () => {
    expect(nextLessonId(index, s2, unitD, "d3")).toBeNull();
  });

  it("is null for an unknown lesson, or a unit it cannot place", () => {
    expect(nextLessonId(index, s1, unitA, "nope")).toBeNull();
    // the unit is real but missing from the section chunk we were handed:
    // still fine mid-unit, but we refuse to guess what follows it
    expect(nextLessonId(index, s2, unitA, "a1")).toBe("a2");
    expect(nextLessonId(index, s2, unitA, "a3")).toBeNull();
    expect(nextLessonId(index, null, unitA, "a3")).toBeNull();
  });
});

describe("sectionProgress", () => {
  it("counts the current section from its chunk", () => {
    expect(sectionProgress(index, "s1", s1, done())).toEqual({ finished: 0, total: 2 });
    expect(sectionProgress(index, "s1", s1, done("a1", "a2", "a3"))).toEqual({ finished: 1, total: 2 });
  });

  it("calls every earlier section finished without its chunk", () => {
    expect(sectionProgress(index, "s1", s2, done("b3", "c1"))).toEqual({ finished: 2, total: 2 });
  });

  it("calls every later section untouched without its chunk", () => {
    expect(sectionProgress(index, "s2", s1, done())).toEqual({ finished: 0, total: 2 });
  });

  it("reports a finished course whole, chunk or no chunk", () => {
    const all = done("b3", "d3");
    expect(sectionProgress(index, "s1", null, all)).toEqual({ finished: 2, total: 2 });
    expect(sectionProgress(index, "s2", null, all)).toEqual({ finished: 2, total: 2 });
  });

  it("is null while the current section's chunk is missing or mismatched", () => {
    expect(sectionProgress(index, "s1", null, done())).toBeNull();
    expect(sectionProgress(index, "s1", s2, done())).toBeNull();
  });

  it("is null for a section that is not in the index", () => {
    expect(sectionProgress(index, "nope", s1, done())).toBeNull();
  });
});

describe("asAchievementUnit", () => {
  it("lets a finished unit satisfy unit_complete without its lesson list", () => {
    const stubs = [...s1.units, ...s2.units].map(asAchievementUnit);
    const progress = { completedLessonIds: ["a1", "a2", "a3"] } as never;

    expect(earnedAchievementIds(progress, stubs)).toContain("unit_complete");
  });

  it("does not claim a unit the learner is only partway through", () => {
    const stubs = [...s1.units].map(asAchievementUnit);
    const progress = { completedLessonIds: ["a1", "a2"] } as never;

    expect(earnedAchievementIds(progress, stubs)).not.toContain("unit_complete");
  });
});
