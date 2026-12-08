# Setup

Works on macOS, Linux and Windows 10/11. Everything is driven by Node scripts, so no Bash, tmux
or WSL shell is required on Windows (Docker Desktop itself uses WSL 2 under the hood).

## Prerequisites

| Tool                               | Version                       | Install                                                              |
| ---------------------------------- | ----------------------------- | -------------------------------------------------------------------- |
| Node.js                            | 24 (see `.nvmrc`)             | nodejs.org, `nvm`, or `nvm-windows` / `fnm`                          |
| pnpm                               | 11 (pinned in `package.json`) | `corepack enable`                                                    |
| Docker Desktop                     | current                       | docker.com — on Windows enable the WSL 2 backend                     |
| Git                                | current                       | Git for Windows on Windows (provides the shell the commit hooks use) |
| Playwright Chromium                | —                             | `pnpm --filter @cashflow/e2e exec playwright install chromium`       |
| graphify (optional)                | —                             | `uv tool install graphifyy` or `pipx install graphifyy`              |
| Expo Go / simulators (mobile only) | —                             | Expo Go on a phone; Xcode (macOS only) or Android Studio             |

Line endings are normalised to LF by `.gitattributes`; no `core.autocrlf` setting is needed.

## First run

```sh
pnpm stack setup    # installs deps, starts Supabase, writes apps/api|web|mobile/.env
pnpm stack up       # api :8787, worker, web :5173
```

Open http://localhost:5173, sign in with any 10-digit mobile number, and read the code with
`pnpm stack logs api` (or the last line of `.dev/sms-outbox.jsonl`).

## Everyday commands

| Task                  | Command                                                                           |
| --------------------- | --------------------------------------------------------------------------------- |
| Stack status / logs   | `pnpm stack status` · `pnpm stack logs <api                                       | worker | web> [-f]` |
| Stop                  | `pnpm stack down` (`--all` also stops Supabase)                                   |
| After a migration     | `pnpm stack reset-db` then `pnpm stack db-types`                                  |
| All checks            | `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`     |
| System e2e (stack up) | `pnpm e2e`                                                                        |
| Web on mock data      | `pnpm --filter @cashflow/web dev:mock`                                            |
| Mobile shell          | `pnpm stack up --mobile`, then open in Expo Go / a dev build                      |
| Code graph            | `pnpm graph` (needs graphify); refreshed by git hooks after commit/merge/checkout |

## Platform notes

- **Windows:** run commands from PowerShell, cmd or Git Bash. Expo can build Android only; iOS
  builds need macOS or EAS Build in the cloud.
- **Commit hooks** (husky) run through Git's bundled `sh` on every platform: prettier on staged
  files and Conventional Commit messages (`feat(web): …`).
