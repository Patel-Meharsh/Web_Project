import type { BridgeWebView } from "@webview-bridge/react-native";
import * as Application from "expo-application";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { BackHandler, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";

import { WebView } from "@/bridge";
import { OfflineScreen } from "@/components/offline-screen";
import { openExternal } from "@/lib/open-external";
import { isWebOriginUrl, webUrl } from "@/lib/web-origin";
import { colors } from "@/theme";

const userAgentSuffix = `CashflowApp/${Application.nativeApplicationVersion ?? "0"}`;

function shouldLoadInApp({ url, isTopFrame }: ShouldStartLoadRequest): boolean {
  if (isWebOriginUrl(url) || url === "about:blank" || !isTopFrame) return true;
  void openExternal(url);
  return false;
}

export function AppWebView({ path }: { path: string }) {
  const webView = useRef<BridgeWebView>(null);
  const canGoBack = useRef(false);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  const insets = useSafeAreaInsets();
  const source = useMemo(() => ({ uri: webUrl(path) }), [path]);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (!canGoBack.current) return false;
        webView.current?.goBack();
        return true;
      });
      return () => subscription.remove();
    }, []),
  );

  const remount = () => {
    setFailed(false);
    setGeneration((value) => value + 1);
  };

  if (failed) return <OfflineScreen onRetry={remount} />;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <WebView
        key={generation}
        ref={webView}
        source={source}
        style={styles.webView}
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={shouldLoadInApp}
        onOpenWindow={({ nativeEvent }) => {
          if (isWebOriginUrl(nativeEvent.targetUrl)) {
            webView.current?.injectJavaScript(
              `window.location.assign(${JSON.stringify(nativeEvent.targetUrl)}); true;`,
            );
          } else {
            void openExternal(nativeEvent.targetUrl);
          }
        }}
        onNavigationStateChange={(state) => {
          canGoBack.current = state.canGoBack;
        }}
        onError={() => setFailed(true)}
        onHttpError={({ nativeEvent }) => {
          if (nativeEvent.statusCode >= 500) setFailed(true);
        }}
        onContentProcessDidTerminate={() => webView.current?.reload()}
        onRenderProcessGone={remount}
        applicationNameForUserAgent={userAgentSuffix}
        pullToRefreshEnabled={false}
        bounces={false}
        overScrollMode="never"
        contentInsetAdjustmentBehavior="never"
        allowsBackForwardNavigationGestures
        sharedCookiesEnabled
        allowsInlineMediaPlayback
        webviewDebuggingEnabled={__DEV__}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  webView: { flex: 1, backgroundColor: colors.background },
});
