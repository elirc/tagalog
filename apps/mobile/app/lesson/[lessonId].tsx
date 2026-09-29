import { useEffect, type ReactNode } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Loading } from "@/components/ContentState";
import { LessonPlayer } from "@/components/LessonPlayer";
import { cacheAudio } from "@/lib/audio";
import { loadIndex, resolveLesson } from "@/lib/content";
import { useProgress } from "@/lib/progress";
import { useAsync } from "@/lib/useAsync";
import { spacing, styles } from "@/theme";

/**
 * A lesson deep link resolves through the lessonmap shard for its id, then the
 * unit chunk that holds it (PERF-01) — never the whole course. Unlock is
 * re-checked here, not just hidden behind the course map's links.
 */
export default function LessonScreen() {
  const router = useRouter();
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const { progress } = useProgress();

  const completed = progress.completedLessonIds;
  const found = useAsync(lessonId ?? "", async () => {
    if (!lessonId) return null;
    const index = await loadIndex();
    return resolveLesson(index, lessonId, completed);
  });

  const result = found.status === "ready" ? found.data : null;

  // Pull this unit's clips while the learner is answering, so the rest of the
  // unit still plays real audio if the connection drops (AUD-01/OFF-02).
  const unitId = result?.status === "ok" ? result.unit.id : "";
  const audioRefs = result?.status === "ok" ? Object.keys(result.unit.audioTexts) : null;
  useEffect(() => {
    if (audioRefs) void cacheAudio(audioRefs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId]);

  if (found.status === "loading") {
    return (
      <SafeAreaView style={styles.screen}>
        <Loading what="this lesson" />
      </SafeAreaView>
    );
  }

  if (found.status === "error") {
    return (
      <Fallback onBack={() => router.dismissTo("/")}>
        <Text style={styles.subtitle}>Couldn&apos;t load this lesson</Text>
        <Text style={[styles.muted, { textAlign: "center" }]}>
          It hasn&apos;t been played on this device yet and you appear to be offline.
        </Text>
      </Fallback>
    );
  }

  if (!result || result.status !== "ok") {
    return (
      <Fallback onBack={() => router.dismissTo("/")}>
        <Text style={styles.subtitle}>
          {result?.status === "locked" ? "Finish earlier lessons first" : "Lesson not found"}
        </Text>
      </Fallback>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <LessonPlayer
        key={result.lesson.id}
        lesson={result.lesson}
        unit={result.unit}
        practice={result.practice}
        achievementUnits={result.achievementUnits}
      />
    </SafeAreaView>
  );
}

function Fallback({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={[styles.card, { alignItems: "center", gap: spacing.sm, margin: spacing.md }]}>
        {children}
        <Pressable style={[styles.btnPrimary, { alignSelf: "stretch" }]} onPress={onBack}>
          <Text style={styles.btnPrimaryText}>Back to course</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
