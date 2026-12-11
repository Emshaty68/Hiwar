# Hiwar · حوار

An Arabic-first kit of React components for AI chat interfaces: streaming answers, tool calls, approvals, citations and attachments that work properly in Arabic (RTL) and English (LTR).

> **Status:** early setup (milestone M0). Nothing usable yet. Plan and decisions live in [`docs/`](docs/).

## Requirements

- Node.js ≥ 22.12 (the repo pins 26 in `.node-version`; `fnm use` picks it up)
- pnpm 12 (`corepack enable` or a standalone install)

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Demo app at http://localhost:3000 (`/` redirects to `/ar`) |
| `pnpm lint` | ESLint, including the folder-boundary rules |
| `pnpm typecheck` | Generates Next.js route types, then runs `tsc` |
| `pnpm test` | Unit and component tests (Vitest + Testing Library) |
| `pnpm e2e` | Builds the app and Storybook, then runs Playwright: app tests plus token/contrast checks on Storybook (first time: `pnpm exec playwright install chromium`) |
| `pnpm visual:baseline`, then `pnpm visual` | Screenshots of every fixture in both directions: the first writes your machine's baselines, the second compares with them ([docs/WORKFLOW.md](docs/WORKFLOW.md#visual-tests-d10)) |
| `pnpm build` | Production build |
| `pnpm storybook` | Component workbench at http://localhost:6006, with Locale, Direction and Theme in the toolbar |
| `pnpm build-storybook` | Static Storybook build (runs in CI) |

## Docs

[Audit](docs/AUDIT.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md) · [Tasks](docs/TASKS.md) · [Workflow](docs/WORKFLOW.md) · [Decisions](docs/DECISIONS.md)
