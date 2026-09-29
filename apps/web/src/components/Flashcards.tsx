"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  currentCard,
  DEFAULT_ROUND_SIZE,
  gradeCard,
  revealCard,
  roundCounts,
  roundProgress,
  startRound,
  type FlashcardRound,
  type VocabEntry,
} from "@aral/core";
import { playAudio } from "@/lib/audio";

const ROUND_SIZES = [10, DEFAULT_ROUND_SIZE, 40];

/**
 * Phrasebook flashcards: drill the words currently listed on /words. The
 * round lives in this component only — no events, no XP, no hearts — so
 * leaving the mode simply throws it away.
 *
 * `entries` is the pool the round is drawn from (the search results, or all
 * vocab). The search box is hidden while drilling, so the pool cannot change
 * under a round in progress.
 */
export function Flashcards({ entries, onExit }: { entries: VocabEntry[]; onExit: () => void }) {
  const [size, setSize] = useState(DEFAULT_ROUND_SIZE);
  const [round, setRound] = useState<FlashcardRound<string>>(() =>
    startRound(
      entries.map((e) => e.id),
      Date.now(),
      DEFAULT_ROUND_SIZE,
    ),
  );

  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const card = currentCard(round);
  const entry = card ? byId.get(card) : undefined;

  const cardRef = useRef<HTMLButtonElement>(null);
  const gotItRef = useRef<HTMLButtonElement>(null);

  // keyboard flow: the grade buttons only exist once the card is flipped, so
  // hand focus over to them and back to the next card afterwards
  useEffect(() => {
    if (round.done) return;
    if (round.revealed) gotItRef.current?.focus();
    else cardRef.current?.focus();
  }, [round.revealed, round.done, card]);

  // 1 = again, 2 = got it, mirroring the visible chips (and the exercise views)
  useEffect(() => {
    if (round.done || !round.revealed) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      // Ctrl/Cmd+1 is "switch to tab 1" — grading the card on the way out would be a surprise
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== "1" && e.key !== "2") return;
      e.preventDefault();
      setRound((r) => gradeCard(r, e.key === "1" ? "again" : "got_it"));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [round.done, round.revealed]);

  const deal = (n: number) => {
    setSize(n);
    setRound(
      startRound(
        entries.map((e) => e.id),
        Date.now(),
        n,
      ),
    );
  };

  if (round.done) {
    const counts = roundCounts(round);
    return (
      <div className="center-card" role="status">
        <p className="big-emoji">{counts.missed === 0 ? "🏆" : "🎉"}</p>
        <h2>Round finished</h2>
        <p>
          {counts.total === 0
            ? "No words to drill here."
            : `${counts.firstTry} first try, ${counts.missed} needed another look`}
        </p>
        <SizePicker size={size} onPick={deal} />
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={() => deal(size)}>
            New round
          </button>
          <button type="button" className="btn btn-ghost" onClick={onExit}>
            Back to browse
          </button>
        </div>
      </div>
    );
  }

  if (!entry) return null; // pool and round always come from the same list

  // Changing the size re-deals, so the picker is only offered before the first
  // answer — a stray tap mid-round would throw the round away.
  const fresh = round.learned.length === 0 && round.missed.length === 0 && !round.revealed;

  return (
    <>
      <div className="cards-bar">
        <span className="progress-track thin">
          <span
            className="progress-fill"
            style={{ width: `${roundProgress(round) * 100}%`, display: "block" }}
          />
        </span>
        <span className="cards-count">
          {round.learned.length}/{round.cards.length}
        </span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>
          Back to browse
        </button>
      </div>

      {fresh && <SizePicker size={size} onPick={deal} />}

      <div className="flashcard-wrap">
        <button
          type="button"
          ref={cardRef}
          className={`flashcard${round.revealed ? " revealed" : ""}`}
          onClick={() => setRound(revealCard)}
          aria-label={round.revealed ? undefined : `${entry.lemma} — reveal the translation`}
        >
          <span className="flashcard-lemma">{entry.lemma}</span>
          <span className="flashcard-back" aria-live="polite">
            {round.revealed && (
              <>
                <span className="flashcard-translation">{entry.translation}</span>
                {entry.notes && <span className="flashcard-notes">{entry.notes}</span>}
              </>
            )}
          </span>
          {!round.revealed && <span className="flashcard-hint">Tap or press Space to flip</span>}
        </button>
        <button
          type="button"
          className="word-audio flashcard-audio"
          onClick={() => playAudio(entry.audio, entry.lemma)}
          aria-label={`play audio for ${entry.lemma}`}
          title="play audio"
        >
          🔊
        </button>
      </div>

      {round.revealed && (
        <div className="flashcard-grades">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setRound((r) => gradeCard(r, "again"))}
          >
            <span className="kbd" aria-hidden>
              1
            </span>
            Again
          </button>
          <button
            type="button"
            ref={gotItRef}
            className="btn btn-primary"
            onClick={() => setRound((r) => gradeCard(r, "got_it"))}
          >
            <span className="kbd" aria-hidden>
              2
            </span>
            Got it
          </button>
        </div>
      )}
    </>
  );
}

function SizePicker({ size, onPick }: { size: number; onPick: (n: number) => void }) {
  return (
    <div className="cards-sizes" role="group" aria-label="cards per round">
      <span className="cards-sizes-label">Cards per round</span>
      {ROUND_SIZES.map((n) => (
        <button
          key={n}
          type="button"
          className={`cards-size${n === size ? " active" : ""}`}
          aria-pressed={n === size}
          onClick={() => onPick(n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
