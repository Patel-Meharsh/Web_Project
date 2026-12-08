import type { NativeBridgeMethods } from "@cashflow/bridge";
import { bridge, createWebView } from "@webview-bridge/react-native";

import { nativeBridge } from "@/bridge/native-bridge";
import { isWebOriginUrl } from "@/lib/web-origin";

export const appBridge = bridge<NativeBridgeMethods>(nativeBridge).use((request, next) => {
  if (!request.url || !isWebOriginUrl(request.url)) {
    throw new Error(`Bridge call ${request.method} rejected from a page outside the app origin`);
  }
  return next();
});

export type AppBridge = typeof appBridge;

export const { WebView } = createWebView({ bridge: appBridge, debug: __DEV__ });
