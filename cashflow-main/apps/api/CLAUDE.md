# @cashflow/api

Hono API + pg-boss worker. Every read and write goes through here (architecture §4, §8).

## Commands

- Run via `pnpm stack up` (services `api`, `worker`). Directly: `pnpm dev` / `pnpm dev:worker` (tsx watch). Reads `.env` (written by `pnpm stack setup`).
- `pnpm test`: unit tests always; `*.db.test.ts` run only when `DATABASE_URL` is set.
- After a migration: `pnpm stack reset-db` then `pnpm stack db-types` (regenerates `src/db/types.ts`).
- Dev OTP codes: `pnpm stack logs api`, or `.dev/sms-outbox.jsonl` when `SMS_OUTBOX_FILE` is set (never in production).

## Rules

- Routes are chained on `new Hono<AppEnv>()` so `AppType` (exported from `src/app.ts`) stays typed for `hono/client`. Pin the status on success responses (`c.json(body, 200)`), or clients can't narrow away error bodies.
- Check membership with `requireMember(trx, ...)` inside the same transaction as the read or write.
- Money crosses JSON as strings of minor units. Postgres `bigint` already arrives as a string; parse it with `BigInt` only to call `@cashflow/shared/money`.
- Better Auth owns the `user`, `session`, `account`, `verification`, `rateLimit` tables. Regenerate their SQL with `pnpm exec auth generate` after changing auth plugins.
- `src/app.ts` is imported by `apps/web` for types, so keep Node-only APIs (`process`, `node:*`) out of it and out of `src/context.ts`, `src/http.ts` and `src/routes`.
