# Testing

| Layer                | Lives in                                                                     | Runs                               | Needs                                      |
| -------------------- | ---------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------ |
| Unit / property      | next to the code (`*.test.ts`), e.g. `packages/shared` money with fast-check | `pnpm test`                        | nothing                                    |
| API + DB integration | `apps/api/src/**/*.db.test.ts`                                               | `pnpm --filter @cashflow/api test` | `DATABASE_URL` (skipped otherwise)         |
| Web smoke (mock API) | `apps/web/e2e`                                                               | `pnpm --filter @cashflow/web e2e`  | starts its own Vite with `VITE_API_MOCK=1` |
| System e2e           | `e2e/`                                                                       | `pnpm e2e`                         | the running stack (`pnpm stack up`)        |
| Task verification    | `/verify` skill                                                              | before every PR                    | the running stack                          |

## System e2e (`e2e/`)

- Never starts servers; `global-setup.ts` fails fast with the `pnpm stack up` hint.
- `specs/auth.spec.ts` is the only spec that signs in through the UI. It reads the real OTP from
  the dev SMS outbox (`.dev/sms-outbox.jsonl`, written by the API when `SMS_OUTBOX_FILE` is set)
  and saves `e2e/.auth/session.json`; every other spec loads that session.
- Assert in layers: UI (client) → `/api/...` response (server) → database row via
  `helpers/db.ts` (product). Money assertions compare minor-unit strings.
- Fresh data per run (`freshPhone()`, `runId()`); specs run at 390px and 1280px.
- On failure a trace and screenshot are kept; open with `pnpm --filter @cashflow/e2e e2e:report`.
- New feature → add its journey here. A red test is triaged as real bug / stale test / env before
  anything changes; assertions are never loosened to go green.

## Verification (`/verify`)

Implementation done → `/verify`: a fresh verifier sub-agent drives the app with `playwright-cli`
(saved session or OTP from the outbox) and saves screenshots of the success state into
`evidence/`; then the regression sweep runs.
