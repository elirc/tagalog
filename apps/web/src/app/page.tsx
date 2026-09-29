"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  currentSection,
  currentUnit,
  DEFAULT_DAILY_GOAL_XP,
  displayStreak,
  isFinished,
  isStarted,
  localDayKey,
  sectionProgress,
  type CourseIndex,
  type SectionChunk,
  type UnitChunk,
  type UnitHit,
  type UnitStub,
} from "@aral/core";
import { Header } from "@/components/Header";
import { ContentError } from "@/components/ContentError";
import { PracticeLink } from "@/components/PracticeLink";
import { UnitSearch } from "@/components/UnitSearch";
import { CourseMapSkeleton, Loading } from "@/components/ui/Loading";
import { loadIndex, loadSection, loadUnit } from "@/lib/content";
import { useAsync } from "@/lib/useAsync";
import { deviceTz, useProgress } from "@/lib/progress";

const UNIT_COLORS = ["#4a8f00", "#1cb0f6", "#ce82ff", "#ff9600", "#ff4b4b", "#2bb6a3"];

/** How many unit cards to render at once — a section can hold 800+. */
const PAGE = 40;

/**
 * A unit the learner asked to see, picked out of search. `nonce` makes picking
 * the same unit twice a new request, so the card scrolls back into view.
 */
type Reveal = { sectionId: string; unitId: string; nonce: number };

export default function CourseMapPage() {
  const { progress, ready, user } = useProgress();
  const index = useAsync("index", loadIndex);

  const tz = deviceTz();
  const now = Date.now();
  const todayXp = progress.xpByDay[localDayKey(now, tz)] ?? 0;
  const goal = progress.dailyGoalXp || DEFAULT_DAILY_GOAL_XP;
  const streak = displayStreak(progress.streak, localDayKey(now, tz));

  return (
    <>
      <Header />
      <main className="container" id="main">
        {index.status === "error" ? (
          <ContentError what="the course" />
        ) : !ready || index.status !== "ready" ? (
          <CourseMapSkeleton />
        ) : (
          <>
            {!user && (
              <p className="muted" style={{ fontSize: 15 }}>
                Playing as guest — <Link href="/register">create a free account</Link> to save progress across
                devices.
              </p>
            )}
            <CourseMap
              index={index.data}
              completed={progress.completedLessonIds}
              todayXp={todayXp}
              goal={goal}
              streak={streak}
              started={progress.lessonsCompleted > 0}
            />
          </>
        )}
      </main>
    </>
  );
}

function CourseMap({
  index,
  completed,
  todayXp,
  goal,
  streak,
  started,
}: {
  index: CourseIndex;
  completed: string[];
  todayXp: number;
  goal: number;
  streak: number;
  started: boolean;
}) {
  const done = useMemo(() => new Set(completed), [completed]);
  const here = currentSection(index, done);
  const [sectionId, setSectionId] = useState(here?.id ?? index.sections[0]?.id ?? "");

  // Follow the learner forward when progress carries them into a new section.
  // Keyed on the id so browsing another section is not undone on every render.
  const hereId = here?.id;
  useEffect(() => {
    if (hereId) setSectionId(hereId);
  }, [hereId]);

  const section = useAsync(sectionId, () => loadSection(sectionId));

  // The learner's own section, for the per-tab counts. `ContinueHero` fetches
  // exactly this chunk and the loaders memoize, so it is never a second request.
  const hereChunk = useAsync(hereId ?? "", () => (hereId ? loadSection(hereId) : Promise.resolve(null)));

  // Search jumps the map to another section and opens the unit it found there.
  const [reveal, setReveal] = useState<Reveal | null>(null);
  function pickHit(hit: UnitHit) {
    setSectionId(hit.section.id);
    setReveal((prev) => ({
      sectionId: hit.section.id,
      unitId: hit.unit.id,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }

  return (
    <>
      <ContinueHero
        index={index}
        done={done}
        started={started}
        streak={streak}
        todayXp={todayXp}
        goal={goal}
      />

      <UnitSearch index={index} done={done} onPick={pickHit} />

      <SectionTabs
        index={index}
        done={done}
        hereChunk={hereChunk.status === "ready" ? hereChunk.data : null}
        active={sectionId}
        onPick={setSectionId}
      />

      {section.status === "error" ? (
        <ContentError what="this section" />
      ) : section.status !== "ready" ? (
        <Loading what="units" />
      ) : (
        <UnitList
          section={section.data}
          done={done}
          reveal={reveal?.sectionId === section.data.id ? reveal : null}
        />
      )}
    </>
  );
}

function SectionTabs({
  index,
  done,
  hereChunk,
  active,
  onPick,
}: {
  index: CourseIndex;
  done: ReadonlySet<string>;
  hereChunk: SectionChunk | null;
  active: string;
  onPick: (id: string) => void;
}) {
  // The strip scrolls horizontally and a learner deep in the course lands on
  // a tab that is off-screen to the right; bring it into view on arrival.
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  return (
    <nav className="section-tabs" aria-label="course sections">
      {index.sections.map((s) => {
        // null while the learner's chunk is still in flight; the em dash keeps
        // the line the same shape so no tab resizes when the count arrives.
        const p = sectionProgress(index, s.id, hereChunk, done);
        return (
          <button
            key={s.id}
            ref={s.id === active ? activeRef : undefined}
            type="button"
            className={`section-tab${s.id === active ? " active" : ""}`}
            aria-current={s.id === active ? "true" : undefined}
            onClick={() => onPick(s.id)}
          >
            <span className="section-tab-title">
              {isFinished(s, done) ? "★ " : ""}
              {s.title}
            </span>
            <small>
              {p ? p.finished : "—"}/{s.unitCount} units
            </small>
            <span className="section-tab-track" aria-hidden>
              <span
                className="section-tab-fill"
                style={{ width: p && p.total > 0 ? `${(p.finished / p.total) * 100}%` : 0 }}
              />
            </span>
          </button>
        );
      })}
    </nav>
  );
}

function UnitList({
  section,
  done,
  reveal,
}: {
  section: SectionChunk;
  done: ReadonlySet<string>;
  reveal: Reveal | null;
}) {
  const current = currentUnit(section, done);
  const currentIndex = current?.index ?? 0;
  const revealIndex = reveal ? section.units.findIndex((u) => u.id === reveal.unitId) : -1;
  const revealNonce = reveal?.nonce;

  // Render a window rather than all 800 cards; start it at the learner.
  const [shown, setShown] = useState(() => Math.max(PAGE, currentIndex + 10));
  useEffect(() => {
    // Only ever grow within a section: finishing a lesson moves `currentIndex`,
    // and shrinking the list under someone who pressed "show more" would throw
    // their scroll position away. Switching section starts over.
    setShown(Math.max(PAGE, currentIndex + 10));
  }, [section.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // A unit found by search may sit past the window; grow it so the card exists
  // to be opened. This runs after the reset above, which it must never undo.
  useEffect(() => {
    if (revealIndex >= 0) setShown((n) => Math.max(n, revealIndex + 10));
  }, [revealIndex, revealNonce]);

  const units = section.units.slice(0, shown);

  return (
    <>
      {units.map((unit, i) => (
        <UnitCard
          key={unit.id}
          unit={unit}
          n={i + 1}
          color={UNIT_COLORS[i % UNIT_COLORS.length]!}
          done={done}
          defaultOpen={current?.unit.id === unit.id}
          revealNonce={i === revealIndex ? revealNonce : undefined}
        />
      ))}
      {shown < section.units.length && (
        <button type="button" className="btn btn-ghost btn-block" onClick={() => setShown((n) => n + PAGE)}>
          Show more units ({section.units.length - shown} left)
        </button>
      )}
    </>
  );
}

/**
 * A unit card. Its lessons live in the unit's own chunk, fetched the first
 * time the card is opened — a collapsed card costs no bytes.
 */
function UnitCard({
  unit,
  n,
  color,
  done,
  defaultOpen,
  revealNonce,
}: {
  unit: UnitStub;
  n: number;
  color: string;
  done: ReadonlySet<string>;
  defaultOpen: boolean;
  /** set (and bumped) when search picked this unit: open it and show it */
  revealNonce?: number;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const cardRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (revealNonce === undefined) return;
    setOpen(true);
    cardRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [revealNonce]);

  const finished = isFinished(unit, done);
  const chunk = useAsync(open ? unit.id : "", () =>
    open ? loadUnit(unit.id) : Promise.resolve(null),
  );
  const loaded = chunk.status === "ready" ? chunk.data : null;

  // Exact counts need the lesson list. Until it loads (or while the card is
  // closed) the stub still distinguishes untouched / in progress / complete.
  const doneCount = loaded
    ? loaded.lessons.filter((l) => done.has(l.id)).length
    : finished
      ? unit.lessonCount
      : isStarted(unit, done)
        ? 1
        : 0;
  const pct = unit.lessonCount > 0 ? (doneCount / unit.lessonCount) * 100 : 0;

  return (
    <details
      ref={cardRef}
      className="unit-card"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <span className="unit-badge" style={{ background: color }} aria-hidden>
          {n}
        </span>
        <span className="unit-head-main">
          <h2 className="unit-title">{unit.title}</h2>
          <span className="unit-head-meta">
            <span className="progress-track thin">
              <span
                className="progress-fill"
                style={{ width: `${pct}%`, display: "block", background: color }}
              />
            </span>
            <span className="count">
              {doneCount}/{unit.lessonCount}
            </span>
          </span>
        </span>
        {finished && <span className="unit-done-tag">★ done</span>}
        <span className="unit-chevron" aria-hidden>
          ▼
        </span>
      </summary>
      <div className="unit-body">
        {chunk.status === "error" ? (
          <p style={{ color: "var(--danger)" }}>Couldn&apos;t load this unit.</p>
        ) : !loaded ? (
          <Loading what="lessons" />
        ) : (
          <UnitBody unit={loaded} done={done} />
        )}
      </div>
    </details>
  );
}

function UnitBody({ unit, done }: { unit: UnitChunk; done: ReadonlySet<string> }) {
  const nextLessonId = unit.lessons.find((l) => !done.has(l.id))?.id ?? null;
  return (
    <>
      {unit.description && <p className="unit-desc">{unit.description}</p>}
      {unit.tip && (
        <div className="tip-callout">
          <span className="tip-emoji" aria-hidden>
            💡
          </span>
          <span>{unit.tip}</span>
        </div>
      )}
      {unit.lessons.map((lesson) => {
        const isDone = done.has(lesson.id);
        const isNext = lesson.id === nextLessonId;
        const locked = !isDone && !isNext;
        return (
          <div className="lesson-row" key={lesson.id}>
            <div className={`lesson-dot ${isDone ? "done" : isNext ? "next" : "locked"}`}>
              {isDone ? "★" : isNext ? "▶" : "🔒"}
            </div>
            <span className="lesson-name">{lesson.title}</span>
            <span className="spacer" />
            {!locked && (
              <Link className="btn btn-primary" href={`/lesson/${lesson.id}`}>
                {isDone ? "Practice" : "Start"}
              </Link>
            )}
          </div>
        );
      })}
    </>
  );
}

/**
 * The one obvious next action. Resolving it walks index -> section -> unit,
 * which are the same two chunks the map below is already fetching.
 */
function ContinueHero({
  index,
  done,
  started,
  streak,
  todayXp,
  goal,
}: {
  index: CourseIndex;
  done: ReadonlySet<string>;
  started: boolean;
  streak: number;
  todayXp: number;
  goal: number;
}) {
  const next = useAsync(String(done.size), async () => {
    const section = currentSection(index, done);
    if (!section || isFinished(section, done)) return null;
    const chunk = await loadSection(section.id);
    const found = currentUnit(chunk, done);
    if (!found) return null;
    const unit = await loadUnit(found.unit.id);
    const lesson = unit.lessons.find((l) => !done.has(l.id));
    return lesson ? { unit, lesson, unitNumber: found.index + 1, section } : null;
  });

  if (next.status === "ready" && next.data === null) {
    return (
      <section className="hero">
        <div className="hero-body">
          <p className="hero-kicker">Course complete</p>
          <p className="hero-title">You finished every lesson! 🏆</p>
          <p className="hero-sub">Replay any lesson below to practice and earn hearts back.</p>
          <div className="hero-actions">
            <PracticeLink variant="primary" />
          </div>
        </div>
        <MiniGoalRing todayXp={todayXp} goal={goal} />
      </section>
    );
  }

  const data = next.status === "ready" ? next.data : null;
  return (
    <section className="hero">
      <div className="hero-body">
        <p className="hero-kicker">{started ? "Jump back in" : "Start here"}</p>
        {data ? (
          <>
            <p className="hero-title">{data.lesson.title}</p>
            <p className="hero-sub">
              {data.section.title} · Unit {data.unitNumber} · {data.unit.title}
              {streak > 0 && <> · 🔥 {streak}-day streak</>}
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary" href={`/lesson/${data.lesson.id}`}>
                {started ? "Continue" : "Start learning"} +{data.lesson.xp} XP
              </Link>
              <PracticeLink />
            </div>
          </>
        ) : (
          <p className="hero-sub">Finding your next lesson…</p>
        )}
      </div>
      <MiniGoalRing todayXp={todayXp} goal={goal} />
    </section>
  );
}

/** Compact daily-goal ring for the hero (full editor lives on /stats). */
function MiniGoalRing({ todayXp, goal }: { todayXp: number; goal: number }) {
  const size = 92;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = goal > 0 ? Math.min(1, todayXp / goal) : 0;
  const met = todayXp >= goal;
  const cx = size / 2;
  return (
    <Link href="/stats" title="daily goal — view stats" className="hero-ring">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${todayXp} of ${goal} XP today`}>
        <circle cx={cx} cy={cx} r={r} fill="none" style={{ stroke: "var(--border)" }} strokeWidth={stroke} />
        <circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          style={{ stroke: met ? "var(--warning)" : "var(--primary)", transition: "stroke-dasharray .4s" }}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * frac} ${c}`}
          transform={`rotate(-90 ${cx} ${cx})`}
        />
        <text x={cx} y={cx - 1} textAnchor="middle" style={{ fontSize: 20, fontWeight: 800, fill: "var(--text)" }}>
          {met ? "🎯" : todayXp}
        </text>
        <text x={cx} y={cx + 16} textAnchor="middle" style={{ fontSize: 11, fontWeight: 700, fill: "var(--text-muted)" }}>
          / {goal} XP
        </text>
      </svg>
    </Link>
  );
}
