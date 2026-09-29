"use client";

import { useMemo, useState } from "react";
import type { VocabEntry } from "@aral/core";
import { Header } from "@/components/Header";
import { Flashcards } from "@/components/Flashcards";
import { playAudio } from "@/lib/audio";
import { ContentError } from "@/components/ContentError";
import { Loading } from "@/components/ui/Loading";
import { loadVocab } from "@/lib/content";
import { useAsync } from "@/lib/useAsync";

/**
 * Phrasebook: every vocab entry in the course, searchable, with audio.
 * Pure content view — no progress writes, works logged out.
 */
export default function WordsPage() {
  // The phrasebook is the only screen that needs vocab, so it is its own
  // ~75 KB chunk fetched here rather than shipped with every route (PERF-01).
  const vocab = useAsync("vocab", loadVocab);

  return (
    <>
      <Header />
      <main className="container" id="main">
        {vocab.status === "error" ? (
          <ContentError what="the phrasebook" />
        ) : vocab.status !== "ready" ? (
          <Loading what="phrasebook" />
        ) : (
          <Phrasebook vocab={vocab.data} />
        )}
      </main>
    </>
  );
}

function Phrasebook({ vocab }: { vocab: Record<string, VocabEntry> }) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"browse" | "cards">("browse");

  const all = useMemo(
    () =>
      Object.values(vocab).sort((a, b) =>
        a.lemma.localeCompare(b.lemma, "fil", { sensitivity: "base" }),
      ),
    [vocab],
  );

  const q = query.trim().toLowerCase();
  const shown = q
    ? all.filter(
        (v) =>
          v.lemma.toLowerCase().includes(q) ||
          v.translation.toLowerCase().includes(q) ||
          (v.notes ?? "").toLowerCase().includes(q),
      )
    : all;

  // group by first letter for scannability (search results stay flat)
  const groups = useMemo(() => {
    if (q) return null;
    const by = new Map<string, VocabEntry[]>();
    for (const v of shown) {
      const letter = v.lemma[0]!.toUpperCase();
      if (!by.has(letter)) by.set(letter, []);
      by.get(letter)!.push(v);
    }
    return [...by.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, all]);

  return (
    <>
      <h1 className="page-title">Phrasebook</h1>
      <p className="page-sub">
        All {all.length} words &amp; phrases from the course. Tap 🔊 to hear them.
      </p>
      <div className="mode-tabs" role="group" aria-label="phrasebook mode">
        <button
          type="button"
          className={`mode-tab${mode === "browse" ? " active" : ""}`}
          aria-pressed={mode === "browse"}
          onClick={() => setMode("browse")}
        >
          Browse
        </button>
        <button
          type="button"
          className={`mode-tab${mode === "cards" ? " active" : ""}`}
          aria-pressed={mode === "cards"}
          disabled={shown.length === 0}
          onClick={() => setMode("cards")}
        >
          Flashcards
        </button>
      </div>
      {mode === "cards" ? (
        <>
          {/* the search box is hidden here: the filter chose the pool, and a
              round must not change under the learner mid-drill */}
          <p className="page-sub">
            {q
              ? `Drilling the ${shown.length} words matching “${query.trim()}”.`
              : `Drilling all ${all.length} words.`}
          </p>
          <Flashcards entries={shown} onExit={() => setMode("browse")} />
        </>
      ) : (
        <>
          <input
            className="search-input"
            type="search"
            placeholder="Search Tagalog or English…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search words"
          />
          {shown.length === 0 && <p className="word-empty">No matches for “{query}”.</p>}
          {groups
            ? groups.map(([letter, entries]) => (
                <section key={letter}>
                  <h2 className="word-letter">{letter}</h2>
                  {entries.map((v) => (
                    <WordRow key={v.id} entry={v} />
                  ))}
                </section>
              ))
            : shown.map((v) => <WordRow key={v.id} entry={v} />)}
        </>
      )}
    </>
  );
}

function WordRow({ entry }: { entry: VocabEntry }) {
  return (
    <div className="word-row">
      <button
        className="word-audio"
        onClick={() => playAudio(entry.audio, entry.lemma)}
        aria-label={`play audio for ${entry.lemma}`}
        title="play audio"
      >
        🔊
      </button>
      <div className="word-main">
        <p className="word-lemma">{entry.lemma}</p>
        <p className="word-translation">{entry.translation}</p>
        {entry.notes && <p className="word-notes">{entry.notes}</p>}
      </div>
    </div>
  );
}
