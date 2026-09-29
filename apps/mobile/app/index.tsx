import { useEffect, useMemo, useState } from "react";
import { Link, useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  currentUnit,
  currentSection,
  displayStreak,
  isFinished,
  isStarted,
  levelForXp,
  localDayKey,
  MAX_HEARTS,
  regenerate,
  type CourseIndex,
  type SectionChunk,
  type SectionStub,
  type UnitStub,
} from "@aral/core";
import { ContentError, Loading } from "@/components/ContentState";
import { loadIndex, loadSection, loadUnit, prefetchAhead } from "@/lib/content";
import { deviceTz, useProgress } from "@/lib/progress";
import { useAsync } from "@/lib/useAsync";
import { colors, radii, spacing, styles } from "@/theme";

/** How many unit cards to render at once — a section can hold 800+. */
const PAGE = 40;

export default function CourseMapScreen() {
  const router = useRouter();
  const { progress, user, logout, pendingCount } = useProgress();
  const index = useAsync("index", loadIndex);

  const now = Date.now();
  const hearts = regenerate(progress.hearts, now).hearts;
  const streak = displayStreak(progress.streak, localDayKey(now, deviceTz()));
  const level = levelForXp(progress.xpTotal);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: colors.bg,
          borderBottomWidth: 2,
          borderBottomColor: colors.border,
          gap: spacing.md,
        }}
      >
        <Text style={{ fontSize: 22, fontWeight: "800", color: colors.primary }}>Aral</Text>
        <View
          style={{
            backgroundColor: colors.primaryFill,
            borderRadius: radii.pill,
            paddingHorizontal: 8,
            paddingVertical: 2,
          }}
        >
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>Lv {level}</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Text style={{ fontWeight: "700" }}>🔥 {streak}</Text>
        <Text style={{ fontWeight: "700", color: colors.warningText }}>⚡ {progress.xpTotal}</Text>
        <Text style={{ fontWeight: "700", color: colors.heart }}>
          ❤️ {hearts}/{MAX_HEARTS}
        </Text>
        <Pressable onPress={() => router.push("/stats")} accessibilityLabel="view stats">
          <Text style={{ fontSize: 20 }}>📊</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {!user && (
          <Text style={styles.muted}>
            Playing as guest — <Link href="/register" style={{ color: colors.accent }}>create an account</Link> to
            back up progress.
          </Text>
        )}
        {user && pendingCount > 0 && (
          <Text style={styles.muted}>{pendingCount} change(s) waiting to sync…</Text>
        )}

        {index.status === "error" ? (
          <ContentError what="the course" />
        ) : index.status !== "ready" ? (
          <Loading what="the course" />
        ) : (
          <CourseMap index={index.data} completed={progress.completedLessonIds} />
        )}

        {user ? (
          <Pressable style={styles.btnGhost} onPress={logout}>
            <Text style={styles.btnGhostText}>Log out ({user.email})</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.btnGhost} onPress={() => router.push("/login")}>
            <Text style={styles.btnGhostText}>Log in</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function CourseMap({ index, completed }: { index: CourseIndex; completed: string[] }) {
  const done = useMemo(() => new Set(completed), [completed]);
  const here = currentSection(index, done);
  const [sectionId, setSectionId] = useState(here?.id ?? index.sections[0]?.id ?? "");

  // Follow the learner forward when progress carries them into a new section.
  // Keyed on the id so browsing another section is not undone on every render.
  const hereId = here?.id;
  useEffect(() => {
    if (hereId) setSectionId(hereId);
  }, [hereId]);

  // Warm the chunks just ahead of the learner so the next lessons play with no
  // network (see prefetchAhead for what this replaces of OFF-01). Keyed on how
  // many lessons are done, not the array: hearts regeneration re-derives
  // progress every 30s and would otherwise restart the walk each time.
  const doneCount = completed.length;
  useEffect(() => prefetchAhead(index, completed), [index, doneCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const section = useAsync(sectionId, () => loadSection(sectionId));

  return (
    <>
      <SectionTabs sections={index.sections} done={done} active={sectionId} onPick={setSectionId} />
      {section.status === "error" ? (
        <ContentError what="this section" />
      ) : section.status !== "ready" ? (
        <Loading what="units" />
      ) : (
        <UnitList section={section.data} done={done} />
      )}
    </>
  );
}

function SectionTabs({
  sections,
  done,
  active,
  onPick,
}: {
  sections: SectionStub[];
  done: ReadonlySet<string>;
  active: string;
  onPick: (id: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xs }}
    >
      {sections.map((s) => {
        const selected = s.id === active;
        return (
          <Pressable
            key={s.id}
            onPress={() => onPick(s.id)}
            accessibilityLabel={`section ${s.title}`}
            style={{
              paddingVertical: spacing.sm,
              paddingHorizontal: spacing.md,
              borderRadius: radii.md,
              borderWidth: 2,
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primary : colors.bg,
            }}
          >
            <Text style={{ fontWeight: "800", color: selected ? "#fff" : colors.text }}>
              {isFinished(s, done) ? "★ " : ""}
              {s.title}
            </Text>
            <Text style={{ fontSize: 12, color: selected ? "#fff" : colors.textMuted }}>
              {s.unitCount} units
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function UnitList({ section, done }: { section: SectionChunk; done: ReadonlySet<string> }) {
  const current = currentUnit(section, done);
  const currentIndex = current?.index ?? 0;

  // Render a window rather than all 800 cards; start it at the learner.
  const [shown, setShown] = useState(() => Math.max(PAGE, currentIndex + 10));
  useEffect(() => {
    // Only ever grow within a section: finishing a lesson moves `currentIndex`,
    // and shrinking the list under someone who pressed "show more" would throw
    // their scroll position away. Switching section starts over.
    setShown(Math.max(PAGE, currentIndex + 10));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section.id]);

  return (
    <>
      {section.units.slice(0, shown).map((unit, i) => (
        <UnitCard
          key={unit.id}
          unit={unit}
          n={i + 1}
          done={done}
          defaultOpen={current?.unit.id === unit.id}
        />
      ))}
      {shown < section.units.length && (
        <Pressable style={styles.btnGhost} onPress={() => setShown((n) => n + PAGE)}>
          <Text style={styles.btnGhostText}>
            Show more units ({section.units.length - shown} left)
          </Text>
        </Pressable>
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
  done,
  defaultOpen,
}: {
  unit: UnitStub;
  n: number;
  done: ReadonlySet<string>;
  defaultOpen: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const finished = isFinished(unit, done);
  const chunk = useAsync(open ? unit.id : "", () => (open ? loadUnit(unit.id) : Promise.resolve(null)));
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
  const nextLesson = loaded?.lessons.find((l) => !done.has(l.id))?.id ?? null;

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityLabel={`${open ? "collapse" : "expand"} unit ${unit.title}`}
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.subtitle}>
            Unit {n}: {unit.title}
          </Text>
          <Text style={styles.muted}>
            {doneCount}/{unit.lessonCount} lessons{finished ? "  ★ done" : ""}
          </Text>
        </View>
        <Text style={{ fontSize: 18, color: colors.textMuted }}>{open ? "▲" : "▼"}</Text>
      </Pressable>

      {open &&
        (chunk.status === "error" ? (
          <View style={{ marginTop: spacing.sm }}>
            <Text style={[styles.muted, { color: colors.heart }]}>Couldn&apos;t load this unit.</Text>
          </View>
        ) : !loaded ? (
          <Loading what="lessons" />
        ) : (
          <View>
            {loaded.description ? (
              <Text style={[styles.muted, { marginTop: spacing.sm }]}>{loaded.description}</Text>
            ) : null}
            {loaded.tip ? (
              <View
                style={{
                  flexDirection: "row",
                  gap: spacing.sm,
                  backgroundColor: colors.accentSoft,
                  borderRadius: radii.md,
                  padding: spacing.sm,
                  marginTop: spacing.sm,
                }}
              >
                <Text>💡</Text>
                <Text style={[styles.muted, { flex: 1, color: colors.text }]}>{loaded.tip}</Text>
              </View>
            ) : null}
            {loaded.lessons.map((lesson) => {
              const isDone = done.has(lesson.id);
              const isNext = lesson.id === nextLesson;
              const locked = !isDone && !isNext;
              return (
                <View
                  key={lesson.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                    paddingVertical: spacing.sm,
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: isDone ? colors.warning : isNext ? colors.primaryFill : colors.border,
                    }}
                  >
                    <Text style={{ color: "#fff", fontWeight: "800" }}>
                      {isDone ? "★" : isNext ? "▶" : "🔒"}
                    </Text>
                  </View>
                  <Text style={[styles.body, { fontWeight: "600", flex: 1 }]}>{lesson.title}</Text>
                  {!locked && (
                    <Pressable
                      style={[styles.btnPrimary, { paddingVertical: 8, paddingHorizontal: 16 }]}
                      onPress={() => router.push(`/lesson/${lesson.id}`)}
                    >
                      <Text style={styles.btnPrimaryText}>{isDone ? "Practice" : "Start"}</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        ))}
    </View>
  );
}
