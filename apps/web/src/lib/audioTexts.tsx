"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { playAudio } from "./audio";

/**
 * The TTS text for the audio refs of the unit currently being played.
 *
 * Since PERF-01 there is no course-wide audio map to look a ref up in — each
 * unit chunk carries the text for its own refs. Exercise views are generic
 * and several levels down, so the unit supplies them through context rather
 * than threading a prop through every view.
 */
const AudioTextContext = createContext<Record<string, string | null>>({});

export function AudioTextProvider({
  texts,
  children,
}: {
  texts: Record<string, string | null>;
  children: ReactNode;
}) {
  return <AudioTextContext.Provider value={texts}>{children}</AudioTextContext.Provider>;
}

/**
 * Play an audio ref, speaking the unit's text for it when no recording
 * exists. `fallback` covers refs derived at render time (MatchView builds one
 * from the word itself), which the unit's map does not list.
 */
export function useSpeak(): (ref: string | undefined, fallback?: string) => Promise<boolean> {
  const texts = useContext(AudioTextContext);
  return useCallback(
    (ref, fallback) => playAudio(ref, (ref ? texts[ref] : null) ?? fallback ?? null),
    [texts],
  );
}
