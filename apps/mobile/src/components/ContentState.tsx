import { ActivityIndicator, Text, View } from "react-native";
import { colors, spacing, styles } from "@/theme";

/**
 * The two states every chunk fetch can be in (PERF-01): content arrives over
 * the network now, so a screen that used to read an in-binary bundle has to
 * say "loading" and, when a chunk cannot be had at all, "this failed" rather
 * than rendering nothing.
 */
export function Loading({ what }: { what: string }) {
  return (
    <View style={{ alignItems: "center", gap: spacing.sm, padding: spacing.lg }}>
      <ActivityIndicator color={colors.primary} />
      <Text style={styles.muted}>Loading {what}…</Text>
    </View>
  );
}

export function ContentError({ what }: { what: string }) {
  return (
    <View style={[styles.card, { gap: spacing.xs }]}>
      <Text style={[styles.subtitle, { color: colors.heart }]}>Couldn&apos;t load {what}</Text>
      <Text style={styles.muted}>Check your connection and try again — finished lessons still count.</Text>
    </View>
  );
}
