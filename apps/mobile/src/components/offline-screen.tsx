import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors } from "@/theme";

export function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Can&apos;t reach Cashflow</Text>
      <Text style={styles.body}>Check your connection and try again.</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonLabel}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 32,
    backgroundColor: colors.background,
  },
  title: { fontSize: 20, fontWeight: "600", color: colors.label },
  body: { fontSize: 15, textAlign: "center", color: colors.secondaryLabel },
  button: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 999,
    borderCurve: "continuous",
    backgroundColor: colors.accent,
  },
  pressed: { opacity: 0.7 },
  buttonLabel: { fontSize: 16, fontWeight: "600", color: colors.onAccent },
});
