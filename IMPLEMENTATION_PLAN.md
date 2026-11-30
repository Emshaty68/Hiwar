# Hiwar (حوار) — Implementation Plan, v1

> **Status (2026-11-30):** audited. Parts of this plan are replaced by the proposals in `docs/`: [AUDIT](docs/AUDIT.md) · [ARCHITECTURE](docs/ARCHITECTURE.md) · [DESIGN](docs/DESIGN.md) · [TASKS](docs/TASKS.md) · [WORKFLOW](docs/WORKFLOW.md) · [DECISIONS](docs/DECISIONS.md). Where they disagree, `docs/` wins once approved.

> An Arabic-first kit of React components for AI chat and assistant interfaces, plus a demo app.
> Source: *Frontend to FDE Roadmap*, section 05, project A.

## 1. One-page design doc

**Problem.** Every product team is adding AI features, and their chat UIs are LTR-first. In Arabic they break: mixed Arabic and English lines reorder wrongly, punctuation and numbers jump to the wrong side, code blocks inherit RTL, lists and tables flip in odd ways, and half-streamed markdown flickers. On top of that, most chat UIs handle only the "happy path" and skip the hard states: streaming, stop, retry, errors, tool calls, citations, human approval and uploads.

**Users.**
1. You, first: Hiwar is the chat UI for *Ask Learn2UX* (P3, citations) and the review screen for *Donatella Scout* (P4, tool calls and approvals).
2. Other frontend engineers building Arabic or bilingual AI products (Gulf and Egypt).
3. Hiring managers reading your GitHub: proof of tests, accessibility, design-system thinking and AI UI skills.

**Constraints.** About 2 weekends for v1, ideally before roadmap week 5. Must work with a NestJS SSE backend (P3) and not only with Next.js route handlers.

**Decisions.**

| Decision | Choice | Why |
|---|---|---|
| Distribution | shadcn-style registry inside one Next.js repo (`npx shadcn add <url>`), not an npm package | Copy-in components are easy to adapt in P3/P4; no versioning and bundling work in v1 |
| Message model | Hiwar's own small `HiwarMessage` / `Part` types + an adapter from AI SDK `UIMessage` | Components stay backend-agnostic; P3's NestJS SSE stream maps into the same types |
| Direction | Per-block `dir="auto"`, CSS logical properties, code always `dir="ltr"` | The page has one direction; each paragraph needs its own |
| Markdown | Streaming-safe renderer (evaluate Streamdown vs react-markdown + a "close open syntax" pre-pass) | Unclosed fences and partial tables must not flicker |
| Tests | Deterministic replayed streams (fixtures), never a live LLM in CI | Tests must be repeatable and free |

**Risks.** Bidi edge cases are endless → fix a list of 10 fixture messages and only promise those. Scope creep (voice, history, auth) → out of scope for v1.

## 2. Stack

Next.js (App Router) · TypeScript · Tailwind + shadcn/ui · AI SDK UI (`useChat`) · Storybook · Vitest + Testing Library · Playwright + `@axe-core/playwright` · GitHub Actions · Vercel.
Fonts: IBM Plex Sans Arabic or Noto Sans Arabic via `next/font`, with a slightly taller line height for Arabic.

## 3. Components (the kit)

| Component | Must handle |
|---|---|
| `Thread` / `MessageList` | Stick-to-bottom autoscroll that stops when the user scrolls up; "jump to latest" button; empty state |
| `Message` | Role, avatar, per-part rendering, copy, edit (user), retry (assistant), error state |
| `MarkdownPart` | Streaming markdown; per-block `dir="auto"`; LTR code blocks with copy; tables; lists; inline code inside Arabic text |
| `ReasoningPart` (optional) | Collapsible "thinking" section |
| `ToolCallCard` | States: input streaming → input ready → running → output / error; tool name, args and result (collapsible JSON) |
| `ApprovalCard` | Approve / reject (with optional reason); locked after decision; keyboard and focus handled |
| `Sources` + `CitationMarker` | Inline `[1]` markers, hover/focus preview, source list; links to the exact passage |
| `Composer` | Auto-growing textarea, `dir="auto"`, Enter to send / Shift+Enter newline, Stop while streaming, attachments |
| `Attachments` | Drag-and-drop, paste, picker; type/size validation; image previews; remove; revoke object URLs |
| `HiwarProvider` | Locale (`ar` / `en`), direction, UI strings in both languages, number and date formatting via `Intl` |

## 4. Schedule (about 4 working days + weekday evenings)

### Evening 0 — Setup
- [ ] Repo, Next.js, Tailwind, shadcn init, ESLint, Prettier, conventional commits
- [ ] GitHub Actions: lint, typecheck, unit tests, build
- [ ] This design doc in the README draft

### Weekend 1, day 1 — Foundation
- [ ] `HiwarProvider`: locale, `dir` on `<html>`, bilingual strings, Arabic font
- [ ] Storybook with toolbar toggles for **direction**, **locale** and **theme**
- [ ] `HiwarMessage` / `Part` types and the AI SDK adapter
- [ ] **Fixtures**: 10 scripted streams (pure Arabic, pure English, mixed line, Arabic + code block, table, list, tool call, approval, citations, error mid-stream) and a mock route that replays them token by token

### Weekend 1, day 2 — Core chat
- [ ] `MessageList` with stick-to-bottom scrolling
- [ ] `MarkdownPart`: streaming-safe, bidi-correct; unit tests on the fixture strings
- [ ] `Composer` with send, Stop (abort), Retry (regenerate), Edit-and-resend (truncate after the edited message, then resend)
- [ ] Error and empty states

### Weekday evenings
- [ ] `ToolCallCard` with every state, plus stories
- [ ] `Sources` and `CitationMarker`, plus stories

### Weekend 2, day 1 — Actions, uploads, accessibility
- [ ] `ApprovalCard` wired to a demo tool that needs approval
- [ ] `Attachments` with previews and validation
- [ ] Accessibility pass: full keyboard path, visible focus, labels on icon buttons, one `aria-live="polite"` announcement when a reply **finishes** (not per token), focus moves sensibly after send / approve / stop
- [ ] Light and dark themes checked in both directions

### Weekend 2, day 2 — Prove and ship
- [ ] Playwright e2e on the replayed fixtures: send, stream, stop, retry, edit, approve, reject, upload — in `ar` and `en`
- [ ] axe checks in every combination of direction × theme; fail CI on violations
- [ ] Demo app: "Scenarios" mode (fixtures) + "Live" mode (a real model through a route handler, rate-limited)
- [ ] Deploy demo and Storybook to Vercel
- [ ] README: what and why, architecture diagram, install via registry, screenshots in both languages, test count, trade-offs, next steps
- [ ] 60-second demo video; pin the repo

## 5. Definition of done (v1)
- Live demo URL and live Storybook
- All 10 fixtures render correctly in both directions and both themes
- Playwright + axe green in GitHub Actions
- A number for the CV line (e.g. "N e2e tests, 0 axe violations in 4 direction/theme combinations")

## 6. Out of scope for v1
Voice input, saved thread history, auth, npm publishing, multi-model switching UI.

## 7. After v1 (ties to the roadmap)
- **P3 Ask Learn2UX**: write a NestJS SSE → `HiwarMessage` adapter; use `Sources` / `CitationMarker` linking to lesson passages.
- **P4 Donatella Scout**: use `ToolCallCard` and `ApprovalCard` for the brand's review screen.
