# apps/web

The product: React SPA (Vite, TanStack Router + Query, shadcn on Base UI, Tailwind v4).
Also loaded inside the Expo shell's WebViews.

## Commands

```sh
pnpm dev:mock     # in-memory API with seed data; any 6-digit OTP signs in
pnpm dev          # proxies /api to apps/api on :8787
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm e2e          # Playwright smoke at 390px and 1280px, starts its own mock server
```

## Layout

- `src/app` — router, providers, layout, file routes (`src/app/routes`, tree is generated).
- `src/features/<name>` — one folder per feature; `index.ts` is its only public surface.
- `src/shared` — `ui` (shadcn, `components.json` points here), `api` (client interface, fetch+zod
  implementation, mock), `bridge` (native bridge with web fallbacks), `lib`.

Imports go `app → features → shared`. ESLint fails on deep imports into another feature, on
`shared` importing features, and on hex colours or arbitrary Tailwind values in `features`/`app`.

## Rules

- Colours, radii and fonts come from `@cashflow/tokens` via the theme in `src/index.css`.
- Amounts are bigint minor units; arithmetic goes through `@cashflow/shared` money functions.
- Every native call goes through `src/shared/bridge` and must have a web fallback or be hidden.
- Chat UI builds on `shared/ui/bubble`, `message`, `marker`, `attachment`.
