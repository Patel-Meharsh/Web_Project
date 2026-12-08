import * as Linking from "expo-linking";
import { Alert } from "react-native";

export async function openExternal(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Can't open link", "No app on this device can open it.");
  }
}
