---
name: dev-local
description: Start, stop, inspect or reset the Cashflow local stack (Supabase, API, worker, web, optional Expo) with `pnpm stack` (scripts/stack.mjs, works on macOS, Linux and Windows). Use when asked to "run the app", "start dev", "bring the stack up", "is the API running", "show api logs", "get the OTP code", "reset the database", "regenerate db types", or before driving the app in a browser.
---

# dev-local

Everything runs through `pnpm stack` (`scripts/stack.mjs`). Do not start servers by hand.
Servers run in the background; logs are in `.dev/logs/<name>.log`, pids in `.dev/pids/`.

| Service | Command | Port | Needs |
|---|---|---|---|
| (infra) | `pnpm exec supabase start` | 54321 API · 54322 Postgres · 54323 Studio | Docker |
| `api` | `pnpm --filter @cashflow/api dev` | 8787 | Supabase, `apps/api/.env` |
| `worker` | `pnpm --filter @cashflow/api dev:worker` | — | Supabase |
| `web` | `pnpm --filter @cashflow/web dev` | 5173 (proxies `/api` → 8787) | api |
| `mobile` | `pnpm --filter @cashflow/mobile dev` (only with `up --mobile`) | 8081 | web on LAN IP |

Prerequisites: Docker Desktop running, Node 24 + pnpm (`corepack enable`). See `docs/setup.md`.

## Commands

```sh
pnpm stack setup           # first run: pnpm install, Supabase, writes the three .env files
pnpm stack up [--mobile]   # idempotent
pnpm stack status          # services + port check
pnpm stack logs api [-f]   # OTP codes for phone sign-in are printed here (also .dev/sms-outbox.jsonl)
pnpm stack restart <api|worker|web|mobile>
pnpm stack down [--all]    # --all also stops Supabase
pnpm stack reset-db        # reapply supabase/migrations + seed (wipes local data)
pnpm stack db-types        # regenerate apps/api/src/db/types.ts after a migration
```

`setup` never overwrites an existing `.env`. Without a backend,
`pnpm --filter @cashflow/web dev:mock` runs the web app on seeded in-memory data (any 6-digit OTP).

## Troubleshooting

- **Port in use but the service is stopped**: another process holds it. macOS/Linux
  `lsof -ti :8787 | xargs kill`; Windows `netstat -ano | findstr :8787` then `taskkill /PID <pid> /F`.
- **A service exited**: `pnpm stack logs <name>`, fix, `pnpm stack restart <name>`.
- **Docker errors**: start Docker Desktop (WSL 2 backend on Windows), then `pnpm stack up`.
- **API fails on env validation**: delete `apps/api/.env` and rerun `pnpm stack setup`.
- **Phone/simulator can't load the app**: `WEB_URL` in `apps/mobile/.env` must be this machine's LAN IP.
