/**
 * Contract between the web app (apps/web) and the Expo shell (apps/mobile).
 * The shell implements it; the web app calls it when running inside a WebView and
 * falls back to web APIs otherwise. Adding a method here requires a native release,
 * so bump BRIDGE_VERSION and gate the web call on it.
 */

export const BRIDGE_VERSION = 2;

export type Platform = "ios" | "android";

export type AppInfo = {
  bridgeVersion: number;
  nativeVersion: string;
  platform: Platform;
};

export type Contact = {
  id: string;
  name: string;
  phoneNumbers: string[];
};

/** A file picked natively, handed to the web side as a data URL or a local URI it can upload. */
export type FileRef = {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
};

export type HapticKind = "light" | "success" | "warning";

export interface NativeBridge {
  getAppInfo(): Promise<AppInfo>;
  biometricUnlock(): Promise<boolean>;
  registerPush(): Promise<{ token: string } | null>;
  pickContacts(): Promise<Contact[]>;
  pickImage(opts: { source: "camera" | "library" }): Promise<FileRef | null>;
  pickDocument(): Promise<FileRef | null>;
  share(payload: { text?: string; url?: string }): Promise<void>;
  openUpi(uri: string): Promise<void>;
  haptic(kind: HapticKind): Promise<void>;
  setBadge(count: number): Promise<void>;
  /** Since version 2. */
  getAppLockEnabled(): Promise<boolean>;
  /** Since version 2. Asks for biometrics first and resolves to the setting now in effect. */
  setAppLockEnabled(enabled: boolean): Promise<boolean>;
}

/**
 * The contract as a plain object type, the shape `@webview-bridge` expects. The shell registers
 * it with `bridge<NativeBridgeMethods>()` and the web app links with
 * `linkBridge<BridgeStore<NativeBridgeMethods>>()`, so both sides check against one source.
 */
export type NativeBridgeMethods = { [K in keyof NativeBridge]: NativeBridge[K] };
