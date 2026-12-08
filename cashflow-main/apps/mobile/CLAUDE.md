# apps/mobile

Expo shell around `apps/web`: native tabs (Chats, Activity, Account), each hosting one long-lived
WebView, plus the native side of the `@cashflow/bridge` contract. Features belong in `apps/web`;
this app only adds what the web can't do (architecture §2, §6).

## Layout

- `src/app/` routes only: `_layout.tsx` (NativeTabs + app lock), one file per tab.
- `src/components/app-web-view.tsx` navigation allow-list, Android back, offline screen.
- `src/bridge/` `NativeBridge` implementation and the `@webview-bridge/react-native` WebView.
  Calls from pages outside `WEB_URL`'s origin are rejected by middleware.
- `src/lib/` web origin, biometrics, app-lock setting (expo-secure-store).

## Commands

```sh
pnpm --filter @cashflow/mobile typecheck
pnpm --filter @cashflow/mobile lint
pnpm --filter @cashflow/mobile doctor
pnpm --filter @cashflow/mobile ios        # dev build on a simulator (expo run:ios)
npx expo export --platform ios            # from apps/mobile
```

`WEB_URL` (see `.env.example`) picks the web origin; in development use your machine's LAN IP and
the Vite port, e.g. `WEB_URL=http://192.168.1.20:5173`. `ios/` and `android/` are generated
(CNG) and never committed.

## Rules

- Install packages with `npx expo install` so versions match the SDK.
- Adding a bridge method means a new native build: change `packages/bridge` first, bump
  `BRIDGE_VERSION`, and have the web gate on it.
- Load `expo-overview` first for Expo/EAS work.
