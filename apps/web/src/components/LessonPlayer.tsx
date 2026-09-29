"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ACHIEVEMENTS,
  currentExercise,
  earnedAchievementIds,
  isPerfect,
  lessonXp,
  levelForXp,
  localDayKey,
  MAX_HEARTS,
  mistakeLesson,
  msUntilNextHeart,
  reduceEvents,
  regenerate,
  sessionProgress,
  sessionRecap,
  startSession,
  submitAnswer,
  type Lesson,
  type ProgressEvent,
  type AchievementCourseUnit,
  type RecapItem,
  type SessionState,
  type UnitChunk,
  type UserAnswer,
} from "@aral/core";
import { AudioTextProvider, useSpeak } from "@/lib/audioTexts";
import { deviceTz, newEventId, useProgress } from "@/lib/progress";
import { ChoiceView } from "./exercises/ChoiceView";
import { FillBlankView } from "./exercises/FillBlankView";
import { MatchView } from "./exercises/MatchView";
import { PracticeLink } from "./PracticeLink";
import { TapsView } from "./exercises/TapsView";
import { QuitLessonButton } from "./QuitLessonButton";

interface CompletionSummary {
  xp: number;
  perfect: boolean;
  todayXp: number;
  goal: number;
  goalMet: boolean;
  /** achievement ids newly unlocked by this completion */
  newlyUnlocked: string[];
  /** the level just reached, when this completion crossed a threshold */
  leveledUpTo: number | null;
}

type Phase =
  | { kind: "answering" }
  | { kind: "feedback"; correct: boolean; correctAnswer: string; next: SessionState };

/**
 * "lesson" is the real run; "mistakes" is the no-stakes replay of what was
 * missed, driven by the same session machinery over `mistakeLesson`. The
 * mode is what makes the round free: it costs no hearts and records nothing.
 */
type Mode = "lesson" | "mistakes";

/**
 * Drives a lesson session from @aral/core. `practice` runs (replaying a
 * completed lesson) don't cost hearts and refill one on completion (GAM-03).
 */
export function LessonPlayer({
  lesson,
  unit,
  practice,
  achievementUnits,
  nextLessonId,
}: {
  lesson: Lesson;
  unit: UnitChunk;
  practice: boolean;
  achievementUnits: AchievementCourseUnit[];
  /** resolved with the lesson (lib/content), so the player never fetches */
  nextLessonId: string | null;
}) {
  // The unit chunk carries the TTS text for its own refs; exercise views read
  // it from context rather than through four layers of props.
  return (
    <AudioTextProvider texts={unit.audioTexts}>
      <LessonBody
        lesson={lesson}
        practice={practice}
        achievementUnits={achievementUnits}
        nextLessonId={nextLessonId}
      />
    </AudioTextProvider>
  );
}

function LessonBody({
  lesson,
  practice,
  achievementUnits,
  nextLessonId,
}: {
  lesson: Lesson;
  practice: boolean;
  achievementUnits: AchievementCourseUnit[];
  nextLessonId: string | null;
}) {
  const { progress, addEvents } = useProgress();
  const speak = useSpeak();
  const [session, setSession] = useState<SessionState>(() => startSession(lesson));
  const [phase, setPhase] = useState<Phase>({ kind: "answering" });
  const [answer, setAnswer] = useState<UserAnswer | null>(null);
  const [attempt, setAttempt] = useState(0); // remounts exercise views on retry
  const [summary, setSummary] = useState<CompletionSummary | null>(null);
  const [mode, setMode] = useState<Mode>("lesson");
  const completionSent = useRef(false);
  const continueRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const hearts = regenerate(progress.hearts, Date.now()).hearts;
  const exercise = currentExercise(session);
  // practice replays and the mistakes round are both free; only a first,
  // for-real run of a lesson can cost a heart
  const costsHearts = mode === "lesson" && !practice;
  // a practice run has no place in course order to move on to
  const next = practice ? null : nextLessonId;

  // keyboard flow: swapping Check → Continue (and remounting the exercise on
  // advance) would otherwise drop focus to <body> on every transition
  useEffect(() => {
    if (phase.kind === "feedback") continueRef.current?.focus();
    else cardRef.current?.focus();
  }, [phase.kind, attempt]);

  // record the completion event exactly once, and compute the completion summary
  // (goal progress + newly-unlocked achievements) from the projected progress.
  // The mistakes round finishes a *different*, derived session, so guard on
  // the mode as well as the ref: `session.done` goes true a second time, and
  // the ref alone would be the only thing between that and a duplicate
  // `lesson_completed` if this component were ever remounted mid-round.
  useEffect(() => {
    if (mode !== "lesson" || !session.done || completionSent.current) return;
    completionSent.current = true;
    const perfect = isPerfect(session);
    const xp = lessonXp(lesson, perfect);
    const now = Date.now();
    const tz = deviceTz();
    const event: ProgressEvent = {
      id: newEventId(),
      type: "lesson_completed",
      lessonId: lesson.id,
      occurredAt: now,
      perfect,
      xp,
      practice: practice || undefined,
    };
    // diff earned achievements before vs. after folding this completion
    const before = new Set(earnedAchievementIds(progress, achievementUnits));
    const after = reduceEvents([event], tz, now, progress);
    const newlyUnlocked = earnedAchievementIds(after, achievementUnits).filter((id) => !before.has(id));
    const todayXp = after.xpByDay[localDayKey(now, tz)] ?? 0;
    const levelAfter = levelForXp(after.xpTotal);
    setSummary({
      xp,
      perfect,
      todayXp,
      goal: after.dailyGoalXp,
      goalMet: todayXp >= after.dailyGoalXp,
      newlyUnlocked,
      leveledUpTo: levelAfter > levelForXp(progress.xpTotal) ? levelAfter : null,
    });
    addEvents([event]);
  }, [session, mode, lesson, practice, addEvents, progress, achievementUnits]);

  const check = () => {
    if (!exercise || answer === null || phase.kind !== "answering") return;
    const outcome = submitAnswer(session, answer);
    if (!outcome.correct && costsHearts) {
      addEvents([{ id: newEventId(), type: "hearts_lost", occurredAt: Date.now(), count: 1 }]);
    }
    if (exercise.audio && outcome.correct) void speak(exercise.audio);
    setPhase({ kind: "feedback", correct: outcome.correct, correctAnswer: outcome.correctAnswer, next: outcome.state });
  };

  const advance = () => {
    if (phase.kind !== "feedback") return;
    setSession(phase.next);
    setPhase({ kind: "answering" });
    setAnswer(null);
    setAttempt((n) => n + 1);
  };

  // Replay the misses in place — no navigation, so the completion already
  // recorded for this lesson stays recorded. Bumping `attempt` remounts the
  // exercise views and moves focus to the card, exactly like a normal advance.
  const startMistakes = (drill: Lesson) => {
    setMode("mistakes");
    setSession(startSession(drill));
    setPhase({ kind: "answering" });
    setAnswer(null);
    setAttempt((n) => n + 1);
  };

  // Enter drives the whole flow from the keyboard: check when an answer is
  // staged, continue from feedback. Footer buttons and text inputs keep their
  // native Enter behavior (double-firing otherwise).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.closest(".player-footer"))) return;
      if (phase.kind === "feedback") {
        e.preventDefault();
        advance();
      } else if (answer !== null) {
        e.preventDefault();
        check();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // the mistakes round ends on its own small card — the lesson's own
  // completion card (XP, goal, achievements) was already shown and recorded
  if (session.done && mode === "mistakes") {
    const cleared = session.lesson.exercises.length;
    return (
      <div className="center-card">
        <p className="big-emoji">✅</p>
        <h2>Mistakes cleared</h2>
        <p className="mistakes-cleared">
          You worked back through {cleared === 1 ? "the one exercise" : `all ${cleared} exercises`} you missed.
        </p>
        <CompletionActions next={next} />
      </div>
    );
  }

  if (session.done) {
    const perfect = isPerfect(session);
    const recap = sessionRecap(session);
    const drill = mistakeLesson(session);
    return (
      <div className="center-card">
        <p className="big-emoji">{perfect ? "🏆" : "🎉"}</p>
        <h2>{perfect ? "Perfect lesson!" : "Lesson complete!"}</h2>
        <p>
          +{lessonXp(lesson, perfect)} XP{perfect ? " (includes perfect bonus)" : ""}
          {practice ? " · +1 ❤️ for practicing" : ""}
        </p>
        {summary?.leveledUpTo && (
          <p className="levelup" role="status">
            ⬆️ Level up! You reached <strong>Lv {summary.leveledUpTo}</strong>
          </p>
        )}
        {summary &&
          (summary.goalMet ? (
            <p className="completion-goal met">Daily goal met! 🎯</p>
          ) : (
            <p className="completion-goal">
              {summary.todayXp}/{summary.goal} XP toward today&apos;s goal
            </p>
          ))}
        {summary && summary.newlyUnlocked.length > 0 && (
          <div className="unlocked">
            <p className="unlocked-title">
              🎉 New achievement{summary.newlyUnlocked.length > 1 ? "s" : ""} unlocked!
            </p>
            <div className="unlocked-list">
              {summary.newlyUnlocked.map((id) => {
                const a = ACHIEVEMENTS.find((x) => x.id === id);
                if (!a) return null;
                return (
                  <div className="unlocked-item" key={id}>
                    <span className="emoji">{a.emoji}</span>
                    <span>
                      <span className="t">{a.title}</span>
                      <br />
                      <span className="d">{a.description}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {recap.length > 0 && (
          <div className="recap">
            <p className="recap-title">Worth another look</p>
            <ul className="recap-list">
              {recap.map((item) => (
                <RecapRow key={item.exerciseId} item={item} speak={speak} />
              ))}
            </ul>
            {/* non-null exactly when something was missed, i.e. whenever the
                recap has rows and the run was therefore not perfect */}
            {drill && (
              <button
                type="button"
                className="practice-these"
                aria-label={`Practice the ${recap.length} exercise${recap.length === 1 ? "" : "s"} you missed`}
                onClick={() => startMistakes(drill)}
              >
                Practice these ({recap.length})
              </button>
            )}
          </div>
        )}
        <CompletionActions next={next} />
      </div>
    );
  }

  // gate only between exercises: when the last heart is lost, the user must
  // still see the feedback for the mistake that cost it before this screen
  if (costsHearts && hearts <= 0 && phase.kind === "answering") {
    const ms = msUntilNextHeart(progress.hearts, Date.now());
    // someone who runs out inside their very first lesson has nothing to replay
    const canPractice = progress.completedLessonIds.length > 0;
    return (
      <div className="center-card">
        <p className="big-emoji">💔</p>
        <h2>You're out of hearts</h2>
        <p>
          {canPractice
            ? "Practice a completed lesson to earn one back, or wait for hearts to regenerate."
            : "Hearts regenerate on their own — take a short break and come back."}
        </p>
        {ms !== null && <p className="exercise-hint">Next heart in ~{Math.max(1, Math.ceil(ms / 60_000))} min</p>}
        {canPractice ? (
          <div className="completion-actions">
            <PracticeLink variant="primary" label="Practice · +1 ❤️" />
            <Link href="/" className="completion-secondary">
              Back to course
            </Link>
          </div>
        ) : (
          <Link href="/" className="btn btn-primary">
            Back to course
          </Link>
        )}
      </div>
    );
  }

  if (!exercise) return null;

  const completeMatch = (mistakes: number) => {
    const outcome = submitAnswer(session, "", mistakes);
    if (mistakes > 0 && costsHearts) {
      addEvents([{ id: newEventId(), type: "hearts_lost", occurredAt: Date.now(), count: Math.min(mistakes, hearts) }]);
    }
    setSession(outcome.state);
    setAnswer(null);
    setAttempt((n) => n + 1);
  };

  const disabled = phase.kind === "feedback";
  const key = `${exercise.id}-${attempt}`;

  return (
    <div>
      <div className="player-top">
        <QuitLessonButton />
        <div
          className="progress-track"
          role="progressbar"
          aria-label="lesson progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(sessionProgress(session) * 100)}
        >
          <div className="progress-fill" style={{ width: `${sessionProgress(session) * 100}%` }} />
        </div>
        <span className="hearts">
          {mode === "mistakes" ? "mistakes" : practice ? "practice" : `❤️ ${hearts}/${MAX_HEARTS}`}
        </span>
      </div>

      <div className="exercise-card" ref={cardRef} tabIndex={-1}>
        {exercise.type === "choice" && (
          <ChoiceView key={key} exercise={exercise} onAnswerChange={setAnswer} disabled={disabled} />
        )}
        {(exercise.type === "translate_taps" || exercise.type === "listen") && (
          <TapsView key={key} exercise={exercise} onAnswerChange={setAnswer} disabled={disabled} />
        )}
        {exercise.type === "fill_blank" && (
          <FillBlankView key={key} exercise={exercise} onAnswerChange={setAnswer} disabled={disabled} onSubmit={check} />
        )}
        {exercise.type === "match_pairs" && <MatchView key={key} exercise={exercise} onComplete={completeMatch} />}
      </div>

      {exercise.type !== "match_pairs" && (
        <div
          aria-live="polite"
          className={`player-footer ${phase.kind === "feedback" ? (phase.correct ? "correct" : "wrong") : "neutral"}`}
        >
          {phase.kind === "feedback" ? (
            <>
              <p className="result-line">
                {phase.correct ? "Nice!" : "Not quite."}
                {!phase.correct && phase.correctAnswer && <small>Correct answer: {phase.correctAnswer}</small>}
              </p>
              <button ref={continueRef} className="btn btn-primary btn-block" onClick={advance}>
                Continue
              </button>
            </>
          ) : (
            <button className="btn btn-primary btn-block" disabled={answer === null} onClick={check}>
              Check
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Where to go once a run is over. Shared by the lesson completion card and
 * the mistakes round's, so the two can't drift apart: `next` is already
 * resolved (null on a practice replay, which has no place in course order).
 */
function CompletionActions({ next }: { next: string | null }) {
  return next ? (
    <div className="completion-actions">
      <Link href={`/lesson/${encodeURIComponent(next)}`} className="btn btn-primary btn-block">
        Next lesson
      </Link>
      <Link href="/" className="completion-secondary">
        Back to course
      </Link>
    </div>
  ) : (
    <Link href="/" className="btn btn-primary" style={{ marginTop: 16 }}>
      Continue
    </Link>
  );
}

/**
 * One "Worth another look" row: what was asked, then the correct answer.
 * Whichever line is the Tagalog becomes a play button when the exercise had
 * audio — the unit chunk already carries its text, so this costs no request.
 */
function RecapRow({ item, speak }: { item: RecapItem; speak: ReturnType<typeof useSpeak> }) {
  const line = (className: string, text: string, audio?: string) =>
    audio ? (
      <button type="button" className={`${className} recap-speak`} title="play audio" onClick={() => void speak(audio, text)}>
        <span aria-hidden>🔊</span>
        {text}
      </button>
    ) : (
      <span className={className}>{text}</span>
    );

  return (
    <li className="recap-item">
      {line("recap-ask", item.prompt, item.promptAudio)}
      {line("recap-answer", item.answer, item.answerAudio)}
    </li>
  );
}
