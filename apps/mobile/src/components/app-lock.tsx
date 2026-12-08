import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";

import { isAppLockEnabled } from "@/lib/app-lock-setting";
import { authenticate } from "@/lib/biometrics";
import { colors } from "@/theme";

const RELOCK_AFTER_MS = 60_000;

type LockState = "checking" | "locked" | "unlocked";

export function AppLock() {
  const [state, setState] = useState<LockState>("checking");
  const backgroundedAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    if (await authenticate("Unlock Cashflow")) setState("unlocked");
  }, []);

  const applySetting = useCallback(
    (enabled: boolean) => {
      setState(enabled ? "locked" : "unlocked");
      if (enabled) void unlock();
    },
    [unlock],
  );

  useEffect(() => {
    void isAppLockEnabled().then(applySetting);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background") {
        backgroundedAt.current = Date.now();
      } else if (next === "active" && backgroundedAt.current !== null) {
        const elapsed = Date.now() - backgroundedAt.current;
        backgroundedAt.current = null;
        if (elapsed > RELOCK_AFTER_MS) void isAppLockEnabled().then(applySetting);
      }
    });
    return () => subscription.remove();
  }, [applySetting]);

  if (state === "unlocked") return null;

  return (
    <View style={styles.cover}>
      {state === "locked" && (
        <>
          <Text style={styles.title}>Cashflow is locked</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void unlock()}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Text style={styles.buttonLabel}>Unlock</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    backgroundColor: colors.background,
  },
  title: { fontSize: 20, fontWeight: "600", color: colors.label },
  button: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 999,
    borderCurve: "continuous",
    backgroundColor: colors.accent,
  },
  pressed: { opacity: 0.7 },
  buttonLabel: { fontSize: 16, fontWeight: "600", color: colors.onAccent },
});
