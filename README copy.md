# Cashflow

A money app that works like a chat app: every ledger (a category, a friend, a group) is a chat,
and every transaction is a message with optional attachments. Groups get full Splitwise-style
splitting, balances and settle-up. Web-first; the iOS/Android app is an Expo shell that hosts the
web app.

## Quick start

```sh
corepack enable
pnpm stack setup   # deps, local Supabase (Docker), .env files
pnpm stack up      # http://localhost:5173
```

macOS, Linux and Windows are supported. Details: [docs/setup.md](docs/setup.md).

## Docs

|                                              |                                                             |
| -------------------------------------------- | ----------------------------------------------------------- |
| [docs/requirements.md](docs/requirements.md) | What to build: product requirements, epics and stories      |
| [docs/architecture.md](docs/architecture.md) | How it is built: stack, data model, security, web vs native |
| [docs/testing.md](docs/testing.md)           | Test layers, e2e, verification                              |
| [design/figma.md](design/figma.md)           | Figma screens and design values                             |
| [CLAUDE.md](CLAUDE.md)                       | Map for coding agents                                       |
