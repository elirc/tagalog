import { describe, expect, it } from "vitest";
import { dayKeyMinus, lastNDays, parseDayKey, weekdayOf } from "./dates";

describe("dayKeyMinus", () => {
  it("steps back across month and year boundaries", () => {
    expect(dayKeyMinus("2026-03-01", 1)).toBe("2026-02-28");
    expect(dayKeyMinus("2026-01-01", 1)).toBe("2025-12-31");
    expect(dayKeyMinus("2024-03-01", 1)).toBe("2024-02-29"); // leap day
  });

  it("n=0 is identity and negative n moves forward", () => {
    expect(dayKeyMinus("2026-07-14", 0)).toBe("2026-07-14");
    expect(dayKeyMinus("2026-07-14", -1)).toBe("2026-07-15");
  });

  it("zero-pads", () => {
    expect(dayKeyMinus("2026-10-10", 5)).toBe("2026-10-05");
  });
});

describe("weekdayOf", () => {
  it("matches the calendar", () => {
    expect(weekdayOf("2026-07-12")).toBe(0); // Sunday
    expect(weekdayOf("2026-07-13")).toBe(1); // Monday
    expect(weekdayOf("2026-07-18")).toBe(6); // Saturday
  });
});

describe("lastNDays", () => {
  it("ends at today, oldest first", () => {
    expect(lastNDays("2026-07-14", 3)).toEqual(["2026-07-12", "2026-07-13", "2026-07-14"]);
    expect(lastNDays("2026-07-14", 1)).toEqual(["2026-07-14"]);
    expect(lastNDays("2026-07-14", 0)).toEqual([]);
  });
});

describe("parseDayKey", () => {
  it("splits into numbers", () => {
    expect(parseDayKey("2026-07-04")).toEqual([2026, 7, 4]);
  });
});
