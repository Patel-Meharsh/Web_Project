# Cashflow

WhatsApp-style money app: ledgers are chats, transactions are messages, plus Splitwise-style
group splitting. Web-first; the mobile app is an Expo shell hosting the web app in WebViews.
This file is the map. Depth lives in `docs/` (start at `docs/index.md`).

## Tree

```
apps/web       React SPA — the product (also runs inside the shell's WebViews)
apps/api       Hono API + Better Auth + pg-boss worker — the only path to data
apps/mobile    Expo shell: native tabs, WebViews, native side of the bridge
packages/      shared (money, zod API schemas) · bridge (native contract) · tokens (design)
supabase/      migrations, seed, local stack config (Postgres, Storage, Realtime)
e2e/           system e2e against the running stack (Playwright)
design/        Figma export: screens/, style-guide.md, figma.md
scripts/       stack.mjs — cross-platform local stack launcher (`pnpm stack`)
tooling/       shared tsconfig + eslint config
```

## Golden rules

1. **Money is bigint minor units.** Arithmetic only through `@cashflow/shared/money`; over JSON
   amounts are strings (`"150000"` = ₹1,500.00). Shares must sum to the amount (paid and owed).
2. **The API is the only data path.** Clients never talk to Postgres/Supabase directly; RLS is
   deny-all. Check membership with `requireMember` inside the same transaction.
3. **One contract.** Request/response schemas live in `packages/shared/src/api.ts`; the web
   client is `hono/client` typed by `AppType`. Don't redefine shapes in an app.
4. **Features own folders.** `apps/web/src/features/<name>` exposes only `index.ts`; imports go
   `app → features → shared`. ESLint enforces it.
5. **Tokens only.** Colours, radii, fonts come from `packages/tokens`; no hex or arbitrary values.
6. **Native is the exception.** A screen goes in `apps/web`; `apps/mobile` only adds what the web
   can't do, via `packages/bridge` (bump `BRIDGE_VERSION` when the contract changes) with a web fallback.
7. **Prove it works.** Run `/verify` before a PR: a verifier drives the real app; then
   `format:check · typecheck · lint · test · build · e2e`.

## Where to look

| Need                                                    | Go to                                                                                                     |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Run the app                                             | `pnpm stack setup` once, then `pnpm stack up` · skill `dev-local`                                         |
| What to build (epics, stories, acceptance criteria)     | `docs/requirements.md`                                                                                    |
| Architecture, data model, security, auth                | `docs/architecture.md`                                                                                    |
| Testing layers, e2e, verification                       | `docs/testing.md` · skills `verify`, `playwright-cli`                                                     |
| Code structure questions (who calls X, how A reaches B) | `graphify query "…"` on `graphify-out/` (build with `pnpm graph`)                                         |
| What a screen should look like                          | `design/figma.md`, `design/screens/`, `design/style-guide.md`                                             |
| App-specific rules and commands                         | `apps/web/CLAUDE.md`, `apps/api/CLAUDE.md`, `apps/mobile/CLAUDE.md`                                       |
| Picking a UI library                                    | skill `pick-ui-library` (don't hand-roll toasts, sheets, OTP, virtual lists)                              |
| Components / chat UI                                    | skill `shadcn`; chat builds on `shared/ui/bubble`, `message`                                              |
| Polish and motion                                       | skills `emil-design-eng`, `animate`, `gestures`, `mobile-native`, `break-ui`                              |
| React code                                              | skills `vercel-react-best-practices`, `vercel-composition-patterns`                                       |
| Expo shell                                              | skill `expo-overview` first, then `expo-*` / `eas-*`                                                      |
| Schema, migrations, RLS                                 | skills `supabase-postgres-best-practices`, `supabase`; then `pnpm stack reset-db` + `pnpm stack db-types` |

Project skills live in `.claude/skills`, pinned in `skills-lock.json` (`npx skills install`).

## Commands

```sh
pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build   # all packages via turbo
pnpm e2e                                                                       # needs the stack up
```

Commits follow Conventional Commits (`feat(web): …`, `fix(api): …`); a hook formats staged files.
