# Hiwar · حوار

An Arabic-first kit of React components for AI chat interfaces: streaming answers, tool calls, approvals, citations and attachments that work properly in Arabic (RTL), in English (LTR) and in the mix of both that real replies are.

| | Light | Dark |
|---|---|---|
| **العربية** | ![An Arabic reply with citations](docs/images/demo-ar-light.png) | ![An Arabic approval request](docs/images/demo-ar-dark.png) |
| **English** | ![An English approval request](docs/images/demo-en-light.png) | ![An English tool call that fails](docs/images/demo-en-dark.png) |

> **Site:** [hiwar-mu.vercel.app](https://hiwar-mu.vercel.app) · **Demo:** [Arabic](https://hiwar-mu.vercel.app/ar/demo), [English](https://hiwar-mu.vercel.app/en/demo) · [Docs](https://hiwar-mu.vercel.app/en/docs) · [Storybook](https://hiwar-mu.vercel.app/storybook/) · [Registry](https://hiwar-mu.vercel.app/r/registry.json) · **v0.3.0**, [MIT](LICENSE)

[![The demo video: an Arabic approval request, with the caption "A tool call can wait for a person's approval"](docs/images/demo-video-poster.png)](public/demo/hiwar-demo.mp4)

▶ **[Watch the 52-second demo](public/demo/hiwar-demo.mp4)**: Arabic replies streaming with sources, a table with Stop and Retry, an approval request, English with a failed tool call, and the dark theme. [Shot list](docs/DEMO-VIDEO.md).

## The problem

Chat UIs are built LTR-first. In Arabic they break in small, constant ways: a line that mixes Arabic and English reorders wrongly, punctuation and numbers land on the wrong side, a code block inherits RTL, lists and tables flip in odd ways, and half-streamed markdown flickers. Each is easy to fix once; a chat UI needs all of them fixed together, while the text is still arriving.

Hiwar is that, done once and tested in both directions.

## What it does

- **Direction per block.** The page has one direction; each paragraph, list item, heading and quote takes its own from the majority of its letters, and a table keeps one direction while isolating cells that run the other way. Layout uses CSS logical properties. Code is always left-to-right.
- **Streaming that holds still.** Half-arrived markdown is repaired or held back until it is whole: an open code fence closes itself, a table appears once its header is complete, and a citation or link still being typed waits for its end. The page does not flicker.
- **Parts, not just text.** Tool calls (running, done, failed, with Retry), approval requests (approve or reject, and the reply goes on), numbered citations with previews and a sources list, files attached by picker, paste or drop.
- **Arabic and English built in.** Every string, label and announcement exists in both (`core/strings.ts`), and the live region announces a finished reply in the page's language.
- **Keyboard and screen readers.** A full keyboard path, visible focus, reduced motion, and axe checked on every story and every demo scenario in four combinations (ar/en × light/dark).
- **Phones.** A 375 px layout with safe areas, and Enter adds a line on a touch screen.
- **Backend-agnostic.** The components take Hiwar's own small message types. A small adapter (`adapters/ai-sdk`) maps the AI SDK's `useChat` into them; a NestJS SSE stream would map into the same types.

## How it compares with shadcn/ui and assistant-ui

Both are broader than Hiwar, and Hiwar doesn't try to replace them:
- [shadcn/ui](https://ui.shadcn.com/docs/ai-elements) now has chat components (Message Scroller, Message, Bubble, Trace, Code Block) and 21 AI Elements patterns.
- [assistant-ui](https://www.assistant-ui.com/) has a runtime for many backends and platforms, with thread history, voice and generative UI.

Both handle **layout** direction: logical classes that mirror under `dir="rtl"`. assistant-ui's [RTL guide](https://www.assistant-ui.com/docs/guides/rtl) says text that mixes Arabic and English "relies on the browser's bidi algorithm", and suggests pinning spans yourself.

That **content** is what Hiwar is for:
- each block's direction comes from its own text, while it streams
- code stays left to right
- interface strings and screen-reader announcements ship in Arabic
- the typography is made for Arabic
- tests prove all of it in both directions

What Hiwar doesn't have:
- reasoning views, suggestions, model selection, thread history, voice
- Base UI or React Aria
- platforms other than React on the web

The full comparison is in [docs/COMPETITORS.md](docs/COMPETITORS.md).

## Status

**v0.3.0** is the first public release ([changelog](CHANGELOG.md)). It is a small, finished kit, maintained lightly. It doesn't follow a product roadmap: ideas for later are in [docs/BACKLOG.md](docs/BACKLOG.md), and they depend on real use. Issues and pull requests are welcome.

## Install

The [docs](https://hiwar-mu.vercel.app/en/docs) have the full version. Hiwar is a shadcn registry, not an npm package: you copy the components into your app and own them. It supports **React 19, Tailwind v4 and shadcn** (`components.json` present); React 18 and Tailwind v3 are not supported.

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
- `app`: the demo. It opens on a live chat with a Groq model (`POST /api/live`) and suggestions, and replays recorded fixtures (tool call, approval, sources, error) through the same `useChat` → adapter → UI path. `?scenario=<id>` opens one recorded scenario.
- `examples/groq-nextjs`: a small standalone Next.js app with Hiwar and Groq, with its own install and `.env.example`. Hiwar is a UI library, not a model or a backend: the key stays in your server (see the [AI SDK docs](https://hiwar-mu.vercel.app/en/docs/ai-sdk)).

The folder rule is enforced by ESLint. [Architecture](docs/ARCHITECTURE.md) has the full tree and the decisions behind it ([Decisions](docs/DECISIONS.md)).

## Numbers

As of v0.3.0 (2026-12-14):

| | |
|---|---|
| Unit and component tests (Vitest) | 891 |
| End-to-end tests (Playwright, desktop + phone + Storybook) | 280 |
| Stories checked with axe, in ar/en × light/dark | 84 stories × 4, **0 violations** |
| Demo scenarios checked with axe | 13, in ar and en, **0 violations** |
| Site pages checked with axe (home and docs) | 10, in light and dark, **0 violations** |
| Registry items | 16, installed into a fresh Next.js app in CI |

## Develop

- Node.js ≥ 22.12 (the repo pins 26 in `.node-version`; `fnm use` picks it up)
- pnpm 12 (`corepack enable` or a standalone install)

| Command | What it does |
|---|---|
| `pnpm dev` | The site at http://localhost:3000: home at `/ar` and `/en`, the demo at `/ar/demo` and `/en/demo`, the docs at `/en/docs` |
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

The site, the demo, the registry and Storybook are one Vercel project:

1. Import the GitHub repo in Vercel. `vercel.json` sets the build command, `pnpm build:deploy`.
2. That command builds the registry into `/r`, Storybook into `/storybook`, and the demo.
3. The home page is then at `/ar` and `/en` (`/` goes to `/ar`), the demo at `/{locale}/demo`, the docs at `/en/docs`, the registry at `/r/<item>.json` and Storybook at `/storybook`. `pnpm deploy:check` (CI job `deploy`) checks them after a build.

It is deployed at [hiwar-mu.vercel.app](https://hiwar-mu.vercel.app).

## Project docs

[Changelog](CHANGELOG.md) · [Competitors](docs/COMPETITORS.md) · [Backlog](docs/BACKLOG.md) · [Audit](docs/AUDIT.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md) · [Tasks](docs/TASKS.md) · [Workflow](docs/WORKFLOW.md) · [Decisions](docs/DECISIONS.md)

## License

[MIT](LICENSE) © 2026 Mohamed Elemshaty. Third-party code and assets are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
