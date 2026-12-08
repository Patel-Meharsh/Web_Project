import type { FileRef, HapticKind, NativeBridge, NativeBridgeMethods } from "@cashflow/bridge";
import { linkBridge, type BridgeStore } from "@webview-bridge/web";

const bridge = linkBridge<BridgeStore<NativeBridgeMethods>>();

export const isNativeShell = () =>
  bridge.isWebViewBridgeAvailable || "ReactNativeWebView" in window;

const has = (method: keyof NativeBridge) =>
  isNativeShell() && bridge.isNativeMethodAvailable(method);

export type PickedFile = { name: string; mimeType: string; size: number; file: File };

function fileFromRef(ref: FileRef): Promise<PickedFile> {
  return fetch(ref.dataUrl)
    .then((response) => response.blob())
    .then((blob) => {
      const file = new File([blob], ref.name, { type: ref.mimeType });
      return { name: ref.name, mimeType: ref.mimeType, size: ref.size, file };
    });
}

function pickWithInput(accept: string, capture?: "environment"): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    if (capture) input.capture = capture;
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      resolve(file ? { name: file.name, mimeType: file.type, size: file.size, file } : null);
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

export async function pickImage(source: "camera" | "library"): Promise<PickedFile | null> {
  if (has("pickImage")) {
    const ref = await bridge.pickImage({ source });
    return ref ? fileFromRef(ref) : null;
  }
  return pickWithInput("image/*", source === "camera" ? "environment" : undefined);
}

export async function pickDocument(): Promise<PickedFile | null> {
  if (has("pickDocument")) {
    const ref = await bridge.pickDocument();
    return ref ? fileFromRef(ref) : null;
  }
  return pickWithInput("application/pdf,image/*");
}

export const canShare = () => has("share") || typeof navigator.share === "function";

export async function share(payload: { text?: string; url?: string }) {
  if (has("share")) return bridge.share(payload);
  if (typeof navigator.share === "function") return navigator.share(payload);
}

export const canOpenUpi = () => has("openUpi");

export async function openUpi(uri: string) {
  if (has("openUpi")) await bridge.openUpi(uri);
}

export const canPickContacts = () => has("pickContacts");

export async function pickContacts() {
  return has("pickContacts") ? bridge.pickContacts() : [];
}

export const canUseBiometrics = () => has("biometricUnlock");

export async function biometricUnlock() {
  return has("biometricUnlock") ? bridge.biometricUnlock() : true;
}

export function haptic(kind: HapticKind) {
  if (has("haptic")) void bridge.haptic(kind);
}

export async function setBadge(count: number) {
  if (has("setBadge")) return bridge.setBadge(count);
  if ("setAppBadge" in navigator) {
    await (count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge());
  }
}

export const canUseAppLock = () => has("getAppLockEnabled") && has("setAppLockEnabled");

export async function getAppLockEnabled() {
  return has("getAppLockEnabled") ? bridge.getAppLockEnabled() : false;
}

export async function setAppLockEnabled(enabled: boolean) {
  return has("setAppLockEnabled") ? bridge.setAppLockEnabled(enabled) : false;
}

export async function getAppInfo() {
  return has("getAppInfo") ? bridge.getAppInfo() : null;
}
