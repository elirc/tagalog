import { Stack } from "expo-router";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { loadIndex } from "@/lib/content";
import { ProgressProvider } from "@/lib/progress";

export default function RootLayout() {
  // OFF-04: the index carries the course version and is fetched once per
  // launch; every chunk below it is then requested with that version, so a
  // content release lands without downloading anything up front. Failure is
  // fine — loadIndex falls back to the cached copy and play never blocks.
  useEffect(() => {
    void loadIndex().catch(() => {});
  }, []);

  return (
    <ProgressProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
    </ProgressProvider>
  );
}
