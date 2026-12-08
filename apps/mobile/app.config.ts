import type { ConfigContext, ExpoConfig } from "expo/config";

const WEB_URL = process.env.WEB_URL ?? "https://app.cashflow.example";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Cashflow",
  slug: "cashflow",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "cashflow",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: "app.cashflow",
    supportsTablet: false,
  },
  android: {
    package: "app.cashflow",
    adaptiveIcon: {
      backgroundColor: "#ffffff",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
  },
  runtimeVersion: { policy: "fingerprint" },
  updates: {
    url: process.env.EAS_UPDATE_URL,
    checkAutomatically: "ON_LOAD",
    fallbackToCacheTimeout: 0,
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    [
      "expo-splash-screen",
      {
        backgroundColor: "#ffffff",
        dark: { backgroundColor: "#000000" },
        image: "./assets/images/splash-icon.png",
        imageWidth: 76,
      },
    ],
    [
      "expo-local-authentication",
      { faceIDPermission: "Allow $(PRODUCT_NAME) to use Face ID to unlock the app." },
    ],
    [
      "expo-image-picker",
      {
        photosPermission: "Allow $(PRODUCT_NAME) to attach photos of receipts to your entries.",
        cameraPermission: "Allow $(PRODUCT_NAME) to take photos of receipts for your entries.",
        microphonePermission: false,
      },
    ],
    [
      "expo-contacts",
      {
        contactsPermission: "Allow $(PRODUCT_NAME) to find friends to split expenses with.",
      },
    ],
    "expo-notifications",
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    webUrl: WEB_URL,
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
});
