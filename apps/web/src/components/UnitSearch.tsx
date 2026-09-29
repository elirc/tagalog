"use client";

import { useMemo, useState } from "react";
import {
  currentSection,
  currentUnit,
  isFinished,
  isStarted,
  matchUnits,
  SEARCH_MIN_QUERY,
  type CourseIndex,
  type SearchSection,
  type UnitHit,
} from "@aral/core";
import { loadAllSections } from "@/lib/content";
import { useAsync } from "@/lib/useAsync";

/** How many hits to list before falling back to "N more…". */
const MAX_HITS = 12;

/**
 * Find a unit by name across the whole course.
 *
 * Paging tabs to reach unit 300 of section 6 is hopeless, so searching pulls
 * *all* section chunks — but only once someone has typed something worth
 * matching, and only ever the stub tier (~8 × 90 KB, memoized), never the
 * 4,945 unit chunks behind it.
 */
export function UnitSearch({
  index,
  done,
  onPick,
}: {
  index: CourseIndex;
  done: ReadonlySet<string>;
  onPick: (hit: UnitHit) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim();
  const searching = q.length >= SEARCH_MIN_QUERY;

  // The empty key keeps `useAsync` idle — and fetching nothing — until then.
  const all = useAsync(searching ? `all:${index.id}` : "", () =>
    searching ? loadAllSections(index) : Promise.resolve(null),
  );
  const chunks = all.status === "ready" ? all.data : null;

  const sections: SearchSection[] = useMemo(() => {
    if (!chunks) return [];
    const byId = new Map(chunks.map((c) => [c.id, c]));
    return index.sections.map((section) => ({ section, units: byId.get(section.id)?.units ?? [] }));
  }, [chunks, index.sections]);

  const hits = useMemo(() => matchUnits(sections, q), [sections, q]);

  // The one unit the learner may actually play right now: the first unfinished
  // unit of the first unfinished section (progress is a prefix). Everything
  // after it is locked, everything before it is done.
  const here = currentSection(index, done);
  const hereChunk = chunks?.find((c) => c.id === here?.id) ?? null;
  const currentId = hereChunk ? (currentUnit(hereChunk, done)?.unit.id ?? null) : null;

  return (
    <div className="unit-search">
      <input
        className="search-input unit-search-input"
        type="search"
        placeholder="Find a unit…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        aria-label="Find a unit"
      />
      {searching &&
        (all.status === "error" ? (
          <p className="unit-search-note">Couldn&apos;t load the unit list.</p>
        ) : !chunks ? (
          <p className="unit-search-note">Searching…</p>
        ) : hits.length === 0 ? (
          <p className="unit-search-note">No units match “{q}”.</p>
        ) : (
          <>
            <ul className="unit-search-results">
              {hits.slice(0, MAX_HITS).map((hit) => (
                <li key={hit.unit.id}>
                  <button
                    type="button"
                    className="unit-search-hit"
                    onClick={() => {
                      setQuery("");
                      onPick(hit);
                    }}
                  >
                    <span className="unit-search-title">{hit.unit.title}</span>
                    <span className="unit-search-where">
                      {hit.section.title} · Unit {hit.unitNumber}
                    </span>
                    <span className="unit-search-tag">{tagFor(hit, currentId, done)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {hits.length > MAX_HITS && (
              <p className="unit-search-note">{hits.length - MAX_HITS} more… keep typing to narrow.</p>
            )}
          </>
        ))}
    </div>
  );
}

function tagFor(hit: UnitHit, currentId: string | null, done: ReadonlySet<string>): string {
  if (isFinished(hit.unit, done)) return "★ done";
  if (hit.unit.id === currentId || isStarted(hit.unit, done)) return "▶ current";
  return "🔒 locked";
}
