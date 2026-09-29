"use client";

import Link from "next/link";
import { useState } from "react";

/**
 * The ✕ in a lesson. Leaving mid-lesson throws away every answer so far, so
 * the first press asks; the confirmation is inline (no window.confirm — it
 * blocks the page and looks nothing like the app).
 */
export function QuitLessonButton({ armed: initiallyArmed = false }: { armed?: boolean }) {
  const [armed, setArmed] = useState(initiallyArmed);

  if (!armed) {
    return (
      <button
        type="button"
        className="quit-btn"
        aria-label="quit lesson"
        title="quit lesson"
        onClick={() => setArmed(true)}
      >
        ✕
      </button>
    );
  }

  return (
    <div className="quit-confirm" role="alertdialog" aria-label="Quit this lesson?">
      <span className="quit-confirm-text">Quit? Progress in this lesson is lost.</span>
      <Link href="/" className="btn btn-danger btn-sm">
        Quit
      </Link>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArmed(false)} autoFocus>
        Keep going
      </button>
    </div>
  );
}
