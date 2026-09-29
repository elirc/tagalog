import type { SectionStub, UnitStub } from "./types";

/**
 * Finding a unit by name (523 units over 8 sections).
 *
 * Search runs over the unit *stubs* a client already fetches for the map, so
 * the only text there is to match is the title — a description lives in the
 * unit chunk, and pulling 4,945 of those is exactly what PERF-01 forbids.
 */

/** Below this we don't search: a single letter matches most of the course. */
export const SEARCH_MIN_QUERY = 2;

/** Case- and diacritic-insensitive key, so "Pagkáin" matches "pagkain". */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // strip combining accents (the NFD leftovers)
    .toLowerCase()
    .trim();
}

/** One section paired with its loaded units — what `matchUnits` walks. */
export interface SearchSection {
  section: SectionStub;
  units: readonly UnitStub[];
}

export interface UnitHit {
  section: SectionStub;
  unit: UnitStub;
  /** 1-based position within its section, the number the map puts on the card */
  unitNumber: number;
}

/**
 * Units whose title contains `query`, best first: a title that starts with it,
 * then one where a word does, then a match mid-word. Ties keep course order, so
 * the list reads down the course the way the map does.
 */
export function matchUnits(sections: readonly SearchSection[], query: string): UnitHit[] {
  const q = normalizeForSearch(query);
  if (q.length < SEARCH_MIN_QUERY) return [];

  const ranked: Array<{ rank: number; hit: UnitHit }> = [];
  for (const { section, units } of sections) {
    units.forEach((unit, i) => {
      const rank = rankTitle(normalizeForSearch(unit.title), q);
      if (rank >= 0) ranked.push({ rank, hit: { section, unit, unitNumber: i + 1 } });
    });
  }

  // Array#sort is stable, so equally-ranked hits stay in the order pushed.
  return ranked.sort((a, b) => a.rank - b.rank).map((r) => r.hit);
}

/** 0 = title prefix, 1 = word prefix, 2 = mid-word, -1 = no match. */
function rankTitle(title: string, q: string): number {
  const at = title.indexOf(q);
  if (at < 0) return -1;
  if (at === 0) return 0;
  return /[\s-]/.test(title[at - 1]!) ? 1 : 2;
}
