"use client";

import { useState } from "react";
import type { ListenExercise, TranslateTapsExercise } from "@aral/core";
import { useSpeak } from "@/lib/audioTexts";
import { ExercisePrompt } from "./ExercisePrompt";

/** Tap-the-words builder, used by both translate_taps and listen exercises. */
export function TapsView({
  exercise,
  onAnswerChange,
  disabled,
}: {
  exercise: TranslateTapsExercise | ListenExercise;
  onAnswerChange: (answer: string[] | null) => void;
  disabled: boolean;
}) {
  // picked = indices into wordBank, in tap order (indices allow duplicate words)
  const speak = useSpeak();
  const [picked, setPicked] = useState<number[]>([]);
  const [audioFailed, setAudioFailed] = useState(false);

  const update = (next: number[]) => {
    setPicked(next);
    onAnswerChange(next.length > 0 ? next.map((i) => exercise.wordBank[i]!) : null);
  };

  const isListen = exercise.type === "listen";

  return (
    <div>
      {isListen ? (
        <>
          <p className="exercise-prompt">Tap what you hear</p>
          <button
            type="button"
            className="audio-btn"
            onClick={() => void speak(exercise.audio).then((ok) => setAudioFailed(!ok))}
          >
            🔊 Play
          </button>
          {audioFailed && (
            // a listen exercise without audio is unanswerable (and would cost
            // hearts on every forced guess) — fall back to showing the sentence
            <p className="exercise-hint" role="status">
              🔇 Audio unavailable — tap the words for: <strong>{exercise.answer}</strong>
            </p>
          )}
          {exercise.hint && <p className="exercise-hint">{exercise.hint}</p>}
        </>
      ) : (
        <ExercisePrompt audio={exercise.audio} hint={exercise.hint}>
          {exercise.prompt}
        </ExercisePrompt>
      )}

      <div className="answer-strip" role="group" aria-label="your answer">
        {picked.length === 0 && <span className="answer-placeholder">Tap the words below in order</span>}
        {picked.map((wordIdx, pos) => (
          <button
            key={`${wordIdx}-${pos}`}
            type="button"
            className="word-chip"
            disabled={disabled}
            title="remove"
            onClick={() => update(picked.filter((_, p) => p !== pos))}
          >
            {exercise.wordBank[wordIdx]}
          </button>
        ))}
      </div>

      <div className="word-bank" role="group" aria-label="word bank">
        {exercise.wordBank.map((word, i) => (
          <button
            key={i}
            type="button"
            className={`word-chip${picked.includes(i) ? " used" : ""}`}
            aria-pressed={picked.includes(i)}
            disabled={disabled || picked.includes(i)}
            onClick={() => update([...picked, i])}
          >
            {word}
          </button>
        ))}
      </div>
    </div>
  );
}
