"use client";

import { useEffect } from "react";

/**
 * 1–9 pick the nth option, mirroring the key-cap hints on the chips.
 *
 * Registered on the document like the Enter handler in LessonPlayer, so a
 * learner who never tabbed into the option group can still answer from the
 * keyboard. It stands down while a text field has focus (the digit belongs to
 * what they are typing), while a modifier is held (those are browser and OS
 * shortcuts), and while the view is disabled — i.e. showing feedback, where
 * Enter is the only key that should do anything.
 */
export function useOptionKeys(
  options: readonly string[],
  disabled: boolean,
  pick: (option: string) => void,
) {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > Math.min(options.length, 9)) return;
      e.preventDefault();
      pick(options[n - 1]!);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
}
