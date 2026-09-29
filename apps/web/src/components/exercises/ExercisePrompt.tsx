"use client";

import type { ReactNode } from "react";
import { useSpeak } from "@/lib/audioTexts";

/**
 * The prompt line every exercise opens with: an optional inline play button
 * for the prompt's audio ref, then the prompt text (or arbitrary children for
 * fill-blank, which renders the sentence with an inline blank).
 */
export function ExercisePrompt({
  audio,
  hint,
  children,
}: {
  audio?: string;
  hint?: string;
  children: ReactNode;
}) {
  const speak = useSpeak();
  return (
    <>
      <p className="exercise-prompt">
        {audio && (
          <button
            type="button"
            className="audio-btn audio-btn-inline"
            onClick={() => void speak(audio)}
            aria-label="play audio"
            title="play audio"
          >
            🔊
          </button>
        )}
        {children}
      </p>
      {hint && <p className="exercise-hint">{hint}</p>}
    </>
  );
}
