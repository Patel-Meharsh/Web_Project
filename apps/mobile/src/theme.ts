import { Color } from "expo-router";
import { Platform } from "react-native";

export const colors = {
  background: Platform.select({
    ios: Color.ios.systemBackground,
    default: Color.android.dynamic.surface,
  }),
  label: Platform.select({ ios: Color.ios.label, default: Color.android.dynamic.onSurface }),
  secondaryLabel: Platform.select({
    ios: Color.ios.secondaryLabel,
    default: Color.android.dynamic.onSurfaceVariant,
  }),
  accent: Platform.select({ ios: Color.ios.systemGreen, default: Color.android.dynamic.primary }),
  onAccent: Platform.select({
    ios: Color.ios.systemBackground,
    default: Color.android.dynamic.onPrimary,
  }),
};
