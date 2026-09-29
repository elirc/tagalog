import { describe, expect, it } from "vitest";
import { matchUnits, normalizeForSearch, type SearchSection } from "./search";
import type { SectionStub, UnitStub } from "./types";

function unit(id: string, title: string): UnitStub {
  return { id, title, lessonCount: 3, xp: 30, firstLessonId: `${id}1`, lastLessonId: `${id}3` };
}

function section(id: string, title: string, units: UnitStub[]): SearchSection {
  const stub: SectionStub = {
    id,
    title,
    unitCount: units.length,
    lessonCount: units.length * 3,
    firstLessonId: units[0]!.firstLessonId,
    lastLessonId: units.at(-1)!.lastLessonId,
  };
  return { section: stub, units };
}

const sections: SearchSection[] = [
  section("s1", "Basics", [unit("a", "Greetings"), unit("b", "Polite words")]),
  section("s2", "Out and about", [
    unit("c", "Jeepney and tricycle"),
    unit("d", "Riding the jeepney"),
    unit("e", "Pagkáin at inumin"),
  ]),
];

describe("normalizeForSearch", () => {
  it("folds case and diacritics", () => {
    expect(normalizeForSearch("Pagkáin")).toBe("pagkain");
    expect(normalizeForSearch("  ÑOÑO  ")).toBe("nono");
  });

  it("is a no-op for text that is already plain", () => {
    expect(normalizeForSearch("jeepney")).toBe("jeepney");
  });
});

describe("matchUnits", () => {
  it("ignores a query shorter than two characters", () => {
    expect(matchUnits(sections, "")).toEqual([]);
    expect(matchUnits(sections, "j")).toEqual([]);
    expect(matchUnits(sections, " a ")).toEqual([]);
  });

  it("finds units across sections and numbers them within their section", () => {
    const hits = matchUnits(sections, "jeepney");
    expect(hits.map((h) => h.unit.id)).toEqual(["c", "d"]);
    expect(hits.map((h) => h.unitNumber)).toEqual([1, 2]);
    expect(hits[0]!.section.title).toBe("Out and about");
  });

  it("ranks a title prefix above a word prefix above a mid-word match", () => {
    const ranked = section("s3", "Mixed", [
      unit("x", "The greeting"), // word prefix
      unit("y", "Ungreeted"), // mid-word
      unit("z", "Greet a friend"), // title prefix
    ]);
    expect(matchUnits([ranked], "greet").map((h) => h.unit.id)).toEqual(["z", "x", "y"]);
  });

  it("keeps course order between equally ranked hits", () => {
    // all three are mid-word matches, so nothing reorders them
    expect(matchUnits(sections, "in").map((h) => h.unit.id)).toEqual(["a", "d", "e"]);
  });

  it("matches without diacritics on either side", () => {
    expect(matchUnits(sections, "pagkain").map((h) => h.unit.id)).toEqual(["e"]);
    expect(matchUnits(sections, "PAGKÁIN").map((h) => h.unit.id)).toEqual(["e"]);
  });

  it("returns nothing for a query that matches no title", () => {
    expect(matchUnits(sections, "zzz")).toEqual([]);
    expect(matchUnits([], "jeepney")).toEqual([]);
  });
});
