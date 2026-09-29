"use client";

import Link from "next/link";
import { useMemo } from "react";
import { localDayKey, MAX_HEARTS, pickPracticeLesson, regenerate } from "@aral/core";
import { deviceTz, useProgress } from "@/lib/progress";

/**
 * One tap to a completed lesson worth replaying (see pickPracticeLesson).
 * `/lesson/<id>` runs as practice on its own once the lesson is done, so this
 * is only ever a link — it writes nothing.
 *
 * Renders nothing until there is something to practice, which is why it reads
 * progress itself: every caller (hero, course-complete hero, out-of-hearts
 * screen) can drop it in without threading state through.
 */
export function PracticeLink({
  variant = "secondary",
  label,
}: {
  variant?: "primary" | "secondary";
  label?: string;
}) {
  const { progress, ready } = useProgress();
  const dayKey = localDayKey(Date.now(), deviceTz());
  // a finished course is ~30k completed ids, and the hero re-renders on every
  // section-tab click — pick once per progress change, not once per render
  const lessonId = useMemo(
    () => pickPracticeLesson(progress.completedLessonIds, dayKey),
    [progress.completedLessonIds, dayKey],
  );
  // before hydration there is no local progress yet; rendering nothing keeps
  // the server and client markup identical
  if (!ready || !lessonId) return null;

  const hearts = regenerate(progress.hearts, Date.now()).hearts;
  const text = label ?? (hearts < MAX_HEARTS ? "Practice · +1 ❤️" : "Practice");

  return (
    <Link
      className={`btn ${variant === "primary" ? "btn-primary" : "btn-ghost"} practice-link`}
      href={`/lesson/${lessonId}`}
    >
      {text}
    </Link>
  );
}
