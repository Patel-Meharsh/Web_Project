# Cashflow – Architecture

Status: proposal, 2026-12-07. Nothing is built yet.

## 1. Product in one paragraph

A money app that behaves like WhatsApp. The home screen is a chat list; each "chat" is a
**ledger** — a personal category (Salary, Rent, Food), a 1:1 friend balance, or a group
(Goa Trip, Flat). Inside a ledger, every transaction is a **message bubble**: inflow,
outflow, split expense, settlement, or a plain note, optionally with attachments
(receipts, UPI screenshots, PDFs). Groups and friend ledgers carry the full Splitwise
feature set: unequal splits, balances, simplified debts, settle-up, history.

## 2. Principles

1. **Web is the product.** Every feature works in a desktop/mobile browser. The mobile
   app adds native capabilities; it never holds a feature the web lacks (except things
   the web physically can't do — contacts, share target, biometrics).
2. **Hybrid shell, Blinkit/Uber/Amazon pattern.** Native frame (tabs, stack, device
   APIs) + web screens + a typed bridge. Screens move to native only when measured
   performance demands it.
3. **Three release channels.**
   | Change                                 | Channel            | Store review |
   | -------------------------------------- | ------------------ | ------------ |
   | Any screen, any flow                   | Deploy web app     | No           |
   | Shell JS (tab config, bridge handlers) | EAS Update (OTA)   | No           |
   | New native module / permission         | EAS Build → stores | Yes          |
4. **Money is a ledger, not a number.** Integer minor units, append-only entries,
   balances derived. Edits create history, never silent overwrites.

## 3. Tech stack

| Layer                   | Choice                                                                                                                                                                                  | Why                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Language                | TypeScript everywhere                                                                                                                                                                   | One language for web, shell, API, shared types                       |
| Monorepo                | pnpm workspaces + Turborepo                                                                                                                                                             | Shared types/schemas across apps                                     |
| Web app                 | React + Vite (SPA)                                                                                                                                                                      | App is behind login; SSR adds nothing inside a WebView               |
| Routing                 | TanStack Router                                                                                                                                                                         | Type-safe routes, search-param state                                 |
| Server state            | TanStack Query                                                                                                                                                                          | Caching, optimistic updates, offline retries                         |
| Local state             | Zustand (small)                                                                                                                                                                         | UI-only state                                                        |
| UI                      | Tailwind CSS + shadcn/ui on Base UI (`--base base`)                                                                                                                                     | Tokens map 1:1 from Figma variables; see §3.1                        |
| Forms / validation      | react-hook-form + zod                                                                                                                                                                   | zod schemas shared with API                                          |
| Long lists              | Virtuoso                                                                                                                                                                                | Chat list and reverse-scrolling threads with thousands of rows       |
| Offline                 | Dexie (IndexedDB) outbox + vite-plugin-pwa                                                                                                                                              | Add entries offline, sync later                                      |
| Mobile shell            | Expo (React Native) + expo-router                                                                                                                                                       | Native tabs/stack, OTA via EAS Update                                |
| WebView                 | react-native-webview                                                                                                                                                                    | Hosts the web app                                                    |
| Bridge                  | @webview-bridge (react-native + web)                                                                                                                                                    | Typed native calls from web                                          |
| Native modules          | expo-notifications, expo-secure-store, expo-local-authentication, expo-contacts, expo-image-picker, expo-document-picker, expo-sharing, expo-linking, expo-haptics, share-intent module | See §6                                                               |
| Auth                    | Better Auth (in `apps/api`) — phone OTP, Google, Apple                                                                                                                                  | Owns users and sessions; tables live in the same Postgres            |
| DB / storage / realtime | Supabase (Postgres, Storage, Realtime) — Supabase Auth not used                                                                                                                         | Managed Postgres, private file storage, broadcast fan-out            |
| Business API            | Node.js + TypeScript, Hono (+ typed `hono/client`)                                                                                                                                      | Every read and write, splits, settle-up, jobs                        |
| DB access in API        | Kysely on `pg`                                                                                                                                                                          | Typed SQL, explicit transactions; Better Auth uses Kysely internally |
| Jobs / queue            | pg-boss (on the same Postgres)                                                                                                                                                          | Push fan-out, OCR, exports; no extra infra                           |
| Push                    | Expo Push Service (FCM/APNs underneath) + Web Push                                                                                                                                      | One API for both mobile OSes                                         |
| Hosting                 | Web: Vercel or Cloudflare Pages · API + worker: Fly.io / Railway / Render (container)                                                                                                   | Supabase Edge Functions are Deno, not Node                           |
| Observability           | Sentry (web, RN, Node) + PostHog (product analytics)                                                                                                                                    |                                                                      |
| Testing                 | Vitest (+ fast-check for money), Supabase test DB for RLS, Playwright (web e2e)                                                                                                         |                                                                      |
| CI                      | GitHub Actions + EAS Build                                                                                                                                                              |                                                                      |

### 3.1 UI libraries (from `/pick-ui-library`, Emil Kowalski's curated list)

| Need in Cashflow                                             | Library                           |
| ------------------------------------------------------------ | --------------------------------- |
| Dialogs, popovers, menus, selects                            | base-ui (via shadcn)              |
| Bottom sheets (add expense, split editor, attachment picker) | Base UI Drawer                    |
| Toasts ("Expense added", undo delete)                        | Sonner                            |
| Phone OTP login                                              | input-otp                         |
| Search / quick actions (⌘K on desktop)                       | cmdk                              |
| Balances and totals that change                              | NumberFlow                        |
| Reports (monthly inflow/outflow, category split)             | recharts                          |
| Chat list, transaction threads                               | Virtuoso                          |
| Springs, layout and exit animations                          | motion (plain CSS for hover/fade) |
| Shared UI state                                              | zustand                           |
| Class names / variants                                       | clsx + cva                        |
| Dark mode without flash                                      | next-themes                       |

### 3.2 WhatsApp-style chat components

Start from shadcn's own `Bubble` / `Message` components, which the project maintains, and
copy WhatsApp-specific behaviour from these MIT shadcn registries as source (the code
lands in our repo, no runtime dependency):

| Registry                                                                                      | What to take                                                                                                                                                                           | Caution                                                                                             |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [crafter-station/whatsapp-components](https://github.com/crafter-station/whatsapp-components) | Tail on first bubble of a run, timestamp tucking into the last line, Today/Yesterday dividers, ticks, attachment/document bubbles, `Conversation` item model; behaviour is unit-tested | 1 star, created 2026-09 — treat as reference code, not a dependency                                 |
| [froggy1014/wa-ui](https://github.com/froggy1014/wa-ui)                                       | `chat-list-item` (unread, pin, mute), `message-input`, `reply-bar`, `message-actions` long-press menu, `media-viewer`                                                                  | Uses WhatsApp's own WDS tokens — restyle with our Figma tokens; don't ship WhatsApp's brand colours |

Re-theme everything to `packages/tokens`. Transaction bubbles are our own component
(amount, direction, category, split summary, attachments) built on `Bubble`.

### 3.3 Agent skills (committed in `.claude/skills`, pinned in `skills-lock.json`)

Restore on a fresh clone with `npx skills install`.

| Area                         | Skills                                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI taste, motion, mobile web | emilkowalski/skills: `emil-design-eng`, `pick-ui-library`, `mobile-native`, `animate`, `gestures`, `break-ui`, `fix-layout-shift`, `prototype`, `learn-taste`, `review-animations`, … (20)  |
| Components                   | shadcn-ui/ui: `shadcn`                                                                                                                                                                      |
| React quality                | vercel-labs/agent-skills: `vercel-react-best-practices`, `vercel-composition-patterns`, `web-design-guidelines`, `vercel-react-native-skills`                                               |
| Mobile shell                 | expo/skills: `expo-overview`, `expo-router`, `expo-dom`, `expo-web-to-native`, `expo-project-structure`, `expo-dev-client`, `expo-upgrade`, `eas-update`, `eas-workflows`, `eas-app-stores` |
| Backend                      | supabase/agent-skills: `supabase`, `supabase-postgres-best-practices`                                                                                                                       |

## 4. System diagram

```
┌──────────────────────── Clients ────────────────────────┐
│                                                         │
│  Browser (desktop / mobile)        Expo app (iOS/Android)│
│  ┌───────────────────────┐        ┌───────────────────┐ │
│  │  apps/web (React SPA) │        │ Native tabs/stack │ │
│  │                       │        │ ┌───────────────┐ │ │
│  │                       │        │ │ WebView:      │ │ │
│  │                       │◄─same──┼─┤ apps/web      │ │ │
│  │                       │  code  │ └──────┬────────┘ │ │
│  └──────────┬────────────┘        │  bridge│(typed)   │ │
│             │                     │ ┌──────▼────────┐ │ │
│             │                     │ │ Native modules│ │ │
│             │                     │ └───────────────┘ │ │
│             │                     └─────────┬─────────┘ │
└─────────────┼───────────────────────────────┼───────────┘
              │ all reads + writes            │ push token
              │ (HTTPS, session cookie)       │
   ┌──────────▼──────────┐        ┌───────────▼──────────┐
   │ Supabase            │        │ apps/api (Node/Hono) │
   │  (no Supabase Auth) │◄──────►│  Better Auth         │
   │                     │  SQL   │  money reads/writes  │
   │  Postgres + RLS     │        │  debt simplification │
   │  Realtime           │        │  invites, exports    │
   │  Storage (private)  │        │ worker (pg-boss)     │
   └─────────────────────┘        │  push fan-out, OCR   │
                                  └───────────┬──────────┘
                                              ▼
                                   Expo Push / Web Push / OCR provider
```

**One path for everything:** client → `apps/api` (Better Auth session cookie) → Kysely →
Postgres. The API is the only authorization layer; money rules live in one place.
Same-origin deployment (`/api/*` proxied from the web host) keeps the cookie first-party,
which also makes it work inside the app's WebViews.

**Realtime:** after commit the API publishes to a Supabase Realtime private channel per
ledger/user. Clients subscribe with a short-lived token minted by the API. (Spike item:
confirm the token format Supabase Realtime authorization accepts with our signing keys;
fallback is SSE from `apps/api`.)

## 5. Repository layout

```
cashflow/
├─ apps/
│  ├─ web/            React SPA (the product)
│  ├─ mobile/         Expo shell
│  └─ api/            Node/Hono API + worker
├─ packages/
│  ├─ shared/         zod schemas, DB types (supabase gen types), money utils
│  ├─ bridge/         bridge contract types (shared by web + mobile)
│  └─ tokens/         design tokens exported from Figma → Tailwind theme
├─ supabase/
│  ├─ migrations/     SQL migrations (source of truth for schema + RLS)
│  └─ seed.sql
├─ design/
│  ├─ screens/        PNG exports of Figma frames (reference)
│  └─ figma.md        file links, page → feature map, what is outdated
└─ docs/
```

### 5.1 Templates and patterns to borrow

| Source                                                                          | Take                                                                                                                     | Leave                                                                                              |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| [create-t3-turbo](https://github.com/t3-oss/create-t3-turbo) (MIT, ~6.1k stars) | Turborepo layout, `tooling/` (shared eslint, prettier, tailwind, tsconfig), `packages/ui` for shadcn, CI with pnpm cache | tRPC + Next.js + Drizzle (we use Hono, Kysely, Vite); its better-auth wiring is a useful reference |
| [bulletproof-react](https://github.com/alan2207/bulletproof-react)              | Feature folders inside `apps/web/src/features/*` with one-way imports `app → features → shared`                          | Its specific data-fetching wrappers                                                                |
| [expo/skills `expo-project-structure`](https://github.com/expo/skills)          | Expo Router folder layout for `apps/mobile`                                                                              | —                                                                                                  |

### 5.2 Rules that keep agent-written code modular

1. **Feature folders.** `apps/web/src/features/{ledgers,entries,splits,settle-up,friends,reports,auth}`.
   Each exposes an `index.ts`; features never import each other's internals.
2. **Enforced boundaries.** eslint `import/no-restricted-paths` (or dependency-cruiser) fails CI
   on cross-feature imports and on `apps/*` importing another app.
3. **One schema source.** Request and response zod schemas live in `packages/shared/src/api.ts`;
   the web client is `hono/client` typed by `AppType` from `apps/api`; DB types are Kysely codegen.
4. **Tokens only.** Lint bans raw hex colours and arbitrary spacing in `apps/web`; every value
   comes from `packages/tokens`.
5. **Money only through `packages/shared/money`.** No arithmetic on amounts elsewhere.
6. **Every feature ships with tests** (Vitest for logic, Playwright for its main flow), so an
   agent can verify its own change.
7. **`CLAUDE.md` / `AGENTS.md`** at the root and in each app: commands, boundaries, which skill
   to load for which task.

## 6. Web vs native split

### Native (Expo shell)

| Capability                             | Module                                  | Notes                                                    |
| -------------------------------------- | --------------------------------------- | -------------------------------------------------------- |
| Bottom tabs, screen stack, swipe-back  | expo-router                             | One WebView per tab; details navigate inside the WebView |
| Splash, app icon, deep/universal links | expo-splash-screen, expo-linking        | Group invite links open the app                          |
| App-lock secret, device id             | expo-secure-store                       | Session itself is the WebView's first-party cookie       |
| App lock                               | expo-local-authentication               | Face ID / fingerprint on resume                          |
| Push notifications                     | expo-notifications                      | Token registered with API                                |
| Contacts picker                        | expo-contacts                           | "Add friend / add to group"                              |
| Camera, gallery, documents             | expo-image-picker, expo-document-picker | Receipts and attachments                                 |
| Share target                           | share-intent module                     | Share UPI screenshot / PDF into a ledger                 |
| UPI settle-up                          | expo-linking (`upi://pay?...`)          | Opens GPay / PhonePe / Paytm                             |
| Haptics, badge count                   | expo-haptics, expo-notifications        |                                                          |

### Web (apps/web) — everything else

Onboarding, chat list (ledgers), ledger thread, add inflow/outflow, add split expense
(equal / exact / percent / shares), attachments viewer, balances, simplify debts,
settle-up, group settings, friends, search, reports/charts, export, settings.

### Bridge contract (packages/bridge)

```ts
// packages/bridge is the source of truth; BRIDGE_VERSION = 2.
interface NativeBridge {
  getAppLockEnabled(): Promise<boolean>;
  setAppLockEnabled(enabled: boolean): Promise<void>;
  getAppInfo(): Promise<{ nativeVersion: string; platform: "ios" | "android" }>;
  biometricUnlock(): Promise<boolean>;
  registerPush(): Promise<{ token: string } | null>;
  pickContacts(): Promise<Contact[]>;
  pickImage(opts: { source: "camera" | "library" }): Promise<FileRef | null>;
  pickDocument(): Promise<FileRef | null>;
  share(payload: { text?: string; url?: string }): Promise<void>;
  openUpi(uri: string): Promise<void>;
  haptic(kind: "light" | "success" | "warning"): void;
  setBadge(n: number): void;
}
```

The web app feature-detects the bridge. In a plain browser each call falls back to a
web equivalent (file input, Web Share API, Web Push, etc.) or the UI hides the action.

### WebView rules

- Load the production web origin; keep a cached copy so the app opens offline.
  (iOS WKWebView only runs service workers with App-Bound Domains configured — verify
  during the spike.)
- All WebViews share the default website data store, so IndexedDB/localStorage is
  shared; in-memory state is not — sync via Realtime + TanStack Query invalidation.
- Allow-list navigation to our origin; open everything else in the system browser.
- Version handshake: shell sends its native version; web hides features whose native
  module isn't in that build.

## 7. Data model (Postgres)

```
profiles          id (= auth.users.id), name, phone, avatar_url, default_currency
contacts          owner_id, profile_id | phone, display_name          -- invited or matched
ledgers           id, kind ('category' | 'friend' | 'group'), name, icon, color,
                  currency, owner_id, archived_at, last_entry_at
ledger_members    ledger_id, profile_id, role ('owner'|'member'), last_read_at, muted,
                  cleared_at, archived_at
entries           id, ledger_id, kind ('inflow'|'outflow'|'saving'|'expense'|'settlement'|'note'|'system'),
                  amount_minor bigint, currency, occurred_at, note, category_tag,
                  created_by, idempotency_key unique, version, deleted_at,
                  recurring_rule_id, recurring_occurrence_at, recurring_label
entry_shares      entry_id, profile_id, paid_minor bigint, owed_minor bigint
                  -- invariant: sum(paid) = sum(owed) = entries.amount_minor
entry_revisions   entry_id, version, snapshot jsonb, edited_by, edited_at
attachments       id, entry_id, storage_path, mime, size, width, height
invites           id, ledger_id, code, created_by, expires_at
push_tokens       profile_id, token, platform, updated_at
recurring_rules   id, owner_id, ledger_id, kind, amount_minor, currency, note,
                  schedule jsonb, timezone, start_date, end_date, occurrence_limit,
                  occurrences_created, next_run_at, status, created_at, updated_at
```

- **Chat list** = `ledgers` joined with members, ordered by `last_entry_at`; unread =
  entries after `last_read_at`.
- **Friend lifecycle** is member-scoped: `archived_at` removes a friend chat only from that member's list and authorization scope; the ledger, entries, shares and balances remain for the other member. `cleared_at` is a per-member visibility cutoff; it never deletes shared entries or changes balances. A removed member can start a fresh friend ledger later.
- **Balances** = view summing `paid_minor - owed_minor` per (ledger, profile).
  Friend-level balance across all shared groups = sum over ledgers.
- **Simplify debts** computed in the API from balances (greedy max-creditor /
  max-debtor matching); stored only as a suggestion, settlements are real entries.
- **Personal categories** use `entries.kind` inflow/outflow with no shares.
- **Multi-currency**: amount stored in entry currency; conversion only for display/report.

### Invariants (enforced in API + DB constraints, tested)

1. Every expense: `sum(paid_minor) = sum(owed_minor) = amount_minor`.
2. Sum of balances in a ledger = 0.
3. Retried writes with the same `idempotency_key` create one entry.
4. Edits bump `version` and write an `entry_revisions` row; stale versions are rejected.

## 8. Security

- The API authorizes every request: Better Auth session → user id → membership check inside
  the same transaction as the read or write.
- RLS is enabled on every table with no policies for `anon` / `authenticated`, so the
  Supabase Data API exposes nothing. The API connects with its own Postgres role.
- Clients never hold the service-role key or a DB URL.
- Storage bucket is private; path `ledger/{ledger_id}/{attachment_id}/{file}` (the entry does not exist yet at upload time). The API issues
  signed upload URLs and short-lived signed read URLs after a membership check.
- Rate-limit OTP and invite endpoints (Better Auth rate limiter + API middleware). No money
  values in push payload text beyond what the user sees in-app.

## 9. Realtime, notifications, offline

- **Realtime:** web subscribes to a private channel for the open ledger and one per user for
  chat-list updates; the API broadcasts after each commit (see §4).
- **Notifications:** API enqueues a pg-boss job after commit → worker sends Expo push
  (mobile) / Web Push (browser) to other members.
- **Offline:** new entries go into a Dexie outbox with an idempotency key, shown
  optimistically, flushed when online. Conflicts on edit use `version`.

## 10. Auth

Better Auth runs inside `apps/api`, mounted at `/api/auth/*`, storing users, sessions and
accounts in the same Postgres (generated migration in `supabase/migrations`).

- Methods: phone number OTP (India SMS provider), Google, and Sign in with Apple (needed
  on iOS when other social logins are offered).
- Web: HTTP-only session cookie on the app's own origin.
- App: the WebViews load the same origin, so they share the cookie. The bridge exposes
  `biometricUnlock`; the shell does not handle tokens itself unless a native screen
  needs to call the API, in which case `@better-auth/expo` is the option to evaluate.
- Supabase Auth is not enabled for end users.

## 11. Delivery phases

| Phase               | Scope                                                            | Exit check                                                                                             |
| ------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 0. Spike (1 wk)     | Expo shell + one WebView + bridge `pickImage`; web thread screen | Thread scrolls 1k rows smoothly on mid-range Android; keyboard OK on iPhone; web deploy changes app UI |
| 1. Personal ledgers | Auth, category ledgers, inflow/outflow, attachments, web only    | Usable daily in browser                                                                                |
| 2. Splitwise core   | Friends, groups, splits, balances, simplify, settle-up, realtime | Money invariants pass property tests                                                                   |
| 3. App release      | Push, biometric lock, contacts, share target, UPI, deep links    | Passes App Review 4.2                                                                                  |
| 4. Hardening        | Offline outbox, edit history UI, exports, reports, OCR           |                                                                                                        |

## 12. When to revisit

- A screen can't hit smooth scrolling / input latency in the WebView after
  virtualization → rebuild that screen natively in the Expo shell.
- Money logic starts leaking into RLS policies or clients → move it back into the API.
- pg-boss jobs back up or need fan-out beyond one worker → dedicated queue.

## 13. Alignment with requirements

`docs/requirements.md` defines the product scope and wins where this document is older. The
base implementation covers the core of §7; the requirements add the following, which the
data model and API must grow to support:

- **Category type** on category ledgers (`inflow` | `outflow` | `savings`) and a `saving` entry
  kind; **budgets** per outflow category per period and one total budget per group.
- **Recurring rules** (frequency-specific schedule, IANA timezone, next run and end condition)
  are stored per owner/category. The pg-boss worker polls due rules each minute, materialises every
  missed occurrence at 06:00 local time in one transaction, and uses a deterministic idempotency
  key so retries cannot duplicate an entry (Epic 5).
- **Notifications** table (type, payload, read_at) feeding the feed, banner and push (Epic 11);
  `push_tokens` already exists.
- **Settlement metadata** (method, disputed_at) and **reminders** rate-limited per pair (Epic 10).
- **Placeholder members and invites** for people not yet signed up (Epic 7); `invites` exists.
- **Member roles** (admin/member) and per-member mute (Epic 8, 11).
- **Profile fields**: UPI ID, default currency, consent records (Epics 1, 12, 15).
- **Navigation**: five destinations (Dashboard, My Money, ＋, Splitshare, Account) replace the
  shell's current Chats / Activity / Account tabs (requirements §4).
