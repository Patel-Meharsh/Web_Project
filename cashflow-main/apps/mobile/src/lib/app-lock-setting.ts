import * as SecureStore from "expo-secure-store";

const KEY = "app-lock-enabled";

export async function isAppLockEnabled(): Promise<boolean> {
  return (await SecureStore.getItemAsync(KEY)) === "true";
}

export async function setAppLockEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    await SecureStore.setItemAsync(KEY, "true");
  } else {
    await SecureStore.deleteItemAsync(KEY);
  }
}
