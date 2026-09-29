"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { LessonPlayer } from "@/components/LessonPlayer";
import { ContentError } from "@/components/ContentError";
import { LessonSkeleton } from "@/components/ui/Loading";
import { loadIndex, resolveLesson } from "@/lib/content";
import { useAsync } from "@/lib/useAsync";
import { useProgress } from "@/lib/progress";

/**
 * A lesson deep link resolves through the lessonmap shard for its id, then
 * the unit chunk that holds it (PERF-01) — never the whole course. Unlock is
 * re-checked here, not just hidden behind the course map's links.
 */
export default function LessonPage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const { progress, ready } = useProgress();

  // `ready` gates the lookup: resolving against an empty progress list before
  // localStorage is read would report a lesson the user has unlocked as locked.
  const completed = progress.completedLessonIds;
  const found = useAsync(ready ? lessonId : "", async () => {
    if (!ready) return null;
    const index = await loadIndex();
    return resolveLesson(index, lessonId, completed);
  });

  if (!ready || found.status === "loading") {
    return (
      <main className="container" id="main">
        <LessonSkeleton />
      </main>
    );
  }

  if (found.status === "error") {
    return (
      <main className="container" id="main">
        <ContentError what="this lesson" />
      </main>
    );
  }

  const result = found.data;

  if (!result || result.status === "missing") {
    return (
      <main className="container" id="main">
        <div className="center-card">
          <h2>Lesson not found</h2>
          <Link href="/" className="btn btn-primary">
            Back to course
          </Link>
        </div>
      </main>
    );
  }

  if (result.status === "locked") {
    return (
      <main className="container" id="main">
        <div className="center-card">
          <p className="big-emoji">🔒</p>
          <h2>Finish earlier lessons first</h2>
          <Link href="/" className="btn btn-primary">
            Back to course
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="container" id="main">
      <LessonPlayer
        key={lessonId}
        lesson={result.lesson}
        unit={result.unit}
        practice={result.practice}
        achievementUnits={result.achievementUnits}
        nextLessonId={result.nextLessonId}
      />
    </main>
  );
}
