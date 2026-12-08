import { BRIDGE_VERSION, type Contact, type NativeBridge } from "@cashflow/bridge";
import * as Application from "expo-application";
import { Contact as DeviceContact, ContactField } from "expo-contacts";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { Platform, Share } from "react-native";

import { toFileRef } from "@/bridge/file-ref";
import { setAppLockEnabled, isAppLockEnabled } from "@/lib/app-lock-setting";
import { authenticate } from "@/lib/biometrics";

export const nativeBridge: NativeBridge = {
  async getAppInfo() {
    return {
      bridgeVersion: BRIDGE_VERSION,
      nativeVersion: Application.nativeApplicationVersion ?? "0.0.0",
      platform: Platform.OS === "ios" ? "ios" : "android",
    };
  },

  biometricUnlock() {
    return authenticate("Unlock Cashflow");
  },

  async registerPush() {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Activity",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    const { granted } = current.granted ? current : await Notifications.requestPermissionsAsync();
    if (!granted) return null;
    const { data } = await Notifications.getExpoPushTokenAsync();
    return { token: data };
  },

  async pickContacts() {
    const picked = await DeviceContact.presentPicker();
    if (!picked) return [];
    const details = await picked.getDetails([ContactField.FULL_NAME, ContactField.PHONES]);
    const contact: Contact = {
      id: picked.id,
      name: details.fullName ?? "",
      phoneNumbers: (details.phones ?? []).flatMap((phone) => (phone.number ? [phone.number] : [])),
    };
    return [contact];
  },

  async pickImage({ source }) {
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: "images", quality: 0.8 };
    let result: ImagePicker.ImagePickerResult;
    if (source === "camera") {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) return null;
      result = await ImagePicker.launchCameraAsync(options);
    } else {
      result = await ImagePicker.launchImageLibraryAsync(options);
    }
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return null;
    return toFileRef(
      asset.uri,
      asset.fileName ?? `photo-${Date.now()}.jpg`,
      asset.mimeType ?? "image/jpeg",
    );
  },

  async pickDocument() {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return null;
    return toFileRef(asset.uri, asset.name, asset.mimeType ?? "application/octet-stream");
  },

  async share({ text, url }) {
    if (Platform.OS === "ios" && url) {
      await Share.share({ message: text, url });
      return;
    }
    const message = [text, url].filter(Boolean).join("\n");
    if (message) await Share.share({ message });
  },

  async openUpi(uri) {
    if (!uri.toLowerCase().startsWith("upi:")) {
      throw new Error("openUpi only accepts upi: URIs");
    }
    await Linking.openURL(uri);
  },

  async haptic(kind) {
    if (kind === "light") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      await Haptics.notificationAsync(
        kind === "success"
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning,
      );
    }
  },

  async setBadge(count) {
    await Notifications.setBadgeCountAsync(count);
  },

  getAppLockEnabled: isAppLockEnabled,

  async setAppLockEnabled(enabled) {
    if (!(await authenticate(enabled ? "Turn on app lock" : "Turn off app lock"))) {
      return isAppLockEnabled();
    }
    await setAppLockEnabled(enabled);
    return enabled;
  },
};
