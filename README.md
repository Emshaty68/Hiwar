# Hiwar · حوار

An Arabic-first kit of React components for AI chat interfaces: streaming answers, tool calls, approvals, citations and attachments that work properly in Arabic (RTL), in English (LTR) and in the mix of both that real replies are.

| | Light | Dark |
|---|---|---|
| **العربية** | ![An Arabic reply with citations](docs/images/demo-ar-light.png) | ![An Arabic approval request](docs/images/demo-ar-dark.png) |
| **English** | ![An English approval request](docs/images/demo-en-light.png) | ![An English tool call that fails](docs/images/demo-en-dark.png) |

> **Live demo:** [hiwar-mu.vercel.app](https://hiwar-mu.vercel.app) · [Arabic](https://hiwar-mu.vercel.app/ar) · [English](https://hiwar-mu.vercel.app/en) · [Storybook](https://hiwar-mu.vercel.app/storybook/) · [Registry](https://hiwar-mu.vercel.app/r/registry.json)

[![The demo video: an Arabic approval request, with the caption "A tool call can wait for a person's approval"](docs/images/demo-video-poster.png)](public/demo/hiwar-demo.mp4)

▶ **[Watch the 52-second demo](public/demo/hiwar-demo.mp4)**: Arabic replies streaming with sources, a table with Stop and Retry, an approval request, English with a failed tool call, and the dark theme. [Shot list](docs/DEMO-VIDEO.md).

## The problem

Chat UIs are built LTR-first. In Arabic they break in small, constant ways: a line that mixes Arabic and English reorders wrongly, punctuation and numbers land on the wrong side, a code block inherits RTL, lists and tables flip in odd ways, and half-streamed markdown flickers. Each is easy to fix once; a chat UI needs all of them fixed together, while the text is still arriving.

Hiwar is that, done once and tested in both directions.

## What it does

- **Direction per block.** The page has one direction; each paragraph, list and table takes its own from what it says (`dir="auto"`, CSS logical properties). Code is always left-to-right.
- **Streaming that holds still.** Half-arrived markdown is repaired or held back until it is whole: an open code fence closes itself, a table appears once its header is complete, and a citation or link still being typed waits for its end. The page does not flicker.
- **Parts, not just text.** Tool calls (running, done, failed, with Retry), approval requests (approve or reject, and the reply goes on), numbered citations with previews and a sources list, files attached by picker, paste or drop.
- **Arabic and English built in.** Every string, label and announcement exists in both (`core/strings.ts`), and the live region announces a finished reply in the page's language.
- **Keyboard and screen readers.** A full keyboard path, visible focus, reduced motion, and axe checked on every story and every demo scenario in four combinations (ar/en × light/dark).
- **Phones.** A 375 px layout with safe areas, and Enter adds a line on a touch screen.
- **Backend-agnostic.** The components take Hiwar's own small message types. A small adapter (`adapters/ai-sdk`) maps the AI SDK's `useChat` into them; a NestJS SSE stream would map into the same types.

## How it differs from AI Elements and assistant-ui

Both exist and are good, and Hiwar does not replace them. [AI Elements](https://elements.ai-sdk.dev/) is Vercel's component library for AI SDK apps, installed from a shadcn registry. [assistant-ui](https://www.assistant-ui.com/docs/rtl) documents RTL support, built on logical Tailwind classes and a direction provider.

What Hiwar does differently:

- **Arabic first, not Arabic supported.** Direction is decided per block from the content, strings and announcements ship in Arabic, and the type scale gives Arabic the line height it needs. Hiwar was designed in Arabic and checked in English, not the other way round.
- **Props in, callbacks out.** The components import no AI SDK. Only `adapters/ai-sdk` does, and a lint rule enforces it.
- **Recorded streams as fixtures.** Thirteen scripted conversations (plain, code, a table, citations, a failing tool, an approval, an unclosed fence…) drive the demo, Storybook, the unit tests and the screenshots. Nothing in CI calls a model.
- **The checks are the product.** Both directions are tested for every behaviour, and the accessibility checks run over every story, so a new component cannot quietly skip them.

## Install

Hiwar is a shadcn registry, not an npm package: you copy the components into your app and own them. It supports **React 19, Tailwind v4 and shadcn** (`components.json` present); React 18 and Tailwind v3 are not supported.

Add the registry once to `components.json`, then install by name:

```json
"registries": { "@hiwar": "https://hiwar-mu.vercel.app/r/{name}.json" }
```

```bash
npx shadcn@latest add @hiwar/thread @hiwar/composer @hiwar/ai-sdk-adapter
```

The files land in `components/hiwar/{core,ui,adapters}` and everything they need comes with them (the `theme` item adds Hiwar's colours and the two `@source` lines Tailwind needs for the Markdown renderer). The `registry` job in CI does exactly this into a fresh Next.js app and builds it, on every pull request. [Architecture §8](docs/ARCHITECTURE.md#8-distribution) has the details.

```tsx
'use client';

import { useHiwarChat } from '@/components/hiwar/adapters/ai-sdk/use-hiwar-chat';
import { Composer } from '@/components/hiwar/ui/composer';
import { HiwarProvider } from '@/components/hiwar/ui/hiwar-provider';
import { Thread } from '@/components/hiwar/ui/thread';

export default function Page() {
  const chat = useHiwarChat({ api: '/api/chat' });
  return (
    <HiwarProvider locale="ar">
      <main className="flex h-dvh flex-col">
        <Thread messages={chat.messages} className="flex-1" />
        <Composer status={chat.status} onSend={chat.send} onStop={chat.stop} />
      </main>
    </HiwarProvider>
  );
}
```

## Architecture

```
core  ←  ui  ←  adapters/ai-sdk  ←  app
```

- `core`: plain TypeScript. Types, strings, direction, formatting. No React, no AI SDK.
- `ui`: React components. Props in, callbacks out. No AI SDK.
- `adapters/ai-sdk`: the only place that imports `ai` and `@ai-sdk/react`.
- `app`: the demo. It replays a fixture through the real `useChat` → adapter → UI path.

The folder rule is enforced by ESLint. [Architecture](docs/ARCHITECTURE.md) has the full tree and the decisions behind it ([Decisions](docs/DECISIONS.md)).

## Numbers

As of T5.3 (2026-12-13):

| | |
|---|---|
| Unit and component tests (Vitest) | 891 |
| End-to-end tests (Playwright, desktop + phone + Storybook) | 263 |
| Stories checked with axe, in ar/en × light/dark | 84 stories × 4, **0 violations** |
| Demo scenarios checked with axe | 13, in ar and en, **0 violations** |
| Registry items | 16, installed into a fresh Next.js app in CI |

## Develop

- Node.js ≥ 22.12 (the repo pins 26 in `.node-version`; `fnm use` picks it up)
- pnpm 12 (`corepack enable` or a standalone install)

| Command | What it does |
|---|---|
| `pnpm dev` | Demo app at http://localhost:3000 (`/` redirects to `/ar`) |
| `pnpm lint` | ESLint, including the folder-boundary rules |
| `pnpm typecheck` | Generates Next.js route types, then runs `tsc` |
| `pnpm test` | Unit and component tests (Vitest + Testing Library) |
| `pnpm e2e` | Builds the app and Storybook, then runs Playwright: the demo on desktop and on a phone, and Storybook (first time: `pnpm exec playwright install chromium`) |
| `pnpm visual:baseline`, then `pnpm visual` | Screenshots of every fixture in both directions: the first writes your machine's baselines, the second compares with them ([docs/WORKFLOW.md](docs/WORKFLOW.md#visual-tests-d10)) |
| `pnpm build` | Production build |
| `pnpm storybook` | Component workbench at http://localhost:6006, with Locale, Direction and Theme in the toolbar |
| `pnpm registry:build` | Writes the registry JSON to `public/r` |
| `pnpm registry:check` | Installs three items into a fresh Next.js app and builds it (what the CI job `registry` runs) |
| `pnpm links` | Checks every link in the README and `docs/` (CI job `links`) |
| `pnpm demo:video` | Records the demo video from the live site into `public/demo/` (needs ffmpeg; [docs/DEMO-VIDEO.md](docs/DEMO-VIDEO.md)) |
| `pnpm screenshots` | Retakes the README's screenshots from a running demo (`pnpm build && pnpm start` first) |

## Deploying

The demo, the registry and Storybook are one Vercel project:

1. Import the GitHub repo in Vercel. `vercel.json` sets the build command, `pnpm build:deploy`.
2. That command builds the registry into `/r`, Storybook into `/storybook`, and the demo.
3. The demo is then at `/`, the registry at `/r/<item>.json` and Storybook at `/storybook`. `pnpm deploy:check` (CI job `deploy`) checks all three after a build.

It is deployed at [hiwar-mu.vercel.app](https://hiwar-mu.vercel.app).

## Docs

[Audit](docs/AUDIT.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md) · [Tasks](docs/TASKS.md) · [Workflow](docs/WORKFLOW.md) · [Decisions](docs/DECISIONS.md)
