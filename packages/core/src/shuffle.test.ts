import { describe, expect, it } from "vitest";
import { seededShuffle, stringSeed } from "./shuffle";

describe("seededShuffle", () => {
  const items = ["a", "b", "c", "d", "e", "f"];

  it("is a permutation of the input", () => {
    const out = seededShuffle(items, 42);
    expect([...out].sort()).toEqual([...items].sort());
    expect(items).toEqual(["a", "b", "c", "d", "e", "f"]); // input untouched
  });

  it("is deterministic for a seed", () => {
    expect(seededShuffle(items, 7)).toEqual(seededShuffle(items, 7));
  });

  it("differs across seeds", () => {
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    const orders = new Set(seeds.map((s) => seededShuffle(items, s).join("")));
    expect(orders.size).toBeGreaterThan(1);
  });

  it("handles empty and single-element lists", () => {
    expect(seededShuffle([], 1)).toEqual([]);
    expect(seededShuffle(["x"], 1)).toEqual(["x"]);
  });

  it("tolerates negative and fractional seeds", () => {
    expect(seededShuffle(items, -3.7).length).toBe(6);
  });
});

describe("stringSeed", () => {
  it("is stable and non-negative", () => {
    expect(stringSeed("greetings-1-c1")).toBe(stringSeed("greetings-1-c1"));
    expect(stringSeed("anything")).toBeGreaterThanOrEqual(0);
    expect(stringSeed("")).toBe(0);
  });

  it("separates nearby ids", () => {
    expect(stringSeed("greetings-1-c1")).not.toBe(stringSeed("greetings-1-c2"));
  });
});
