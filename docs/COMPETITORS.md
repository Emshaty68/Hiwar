# Hiwar compared with shadcn/ui and assistant-ui

*Read on 14 December 2026 from each project's own site and docs (sources at the end). This replaces the comparison with AI SDK Elements (`elements.ai-sdk.dev`), which shadcn/ui now says it will deprecate.*

## The two references

### shadcn/ui: chat components and AI Elements

- **What it ships.** Two releases built the chat layer:
  - **June 2026:** five chat components: **Message Scroller**, **Message**, **Bubble**, **Attachment** and **Marker**. It also added the `scroll-fade` and `shimmer` CSS utilities, and **`@shadcn/react`**, a headless package. Its first primitive is the Message Scroller's behaviour: anchoring each turn, following the reply while it streams, restoring a saved thread, keeping place when history is prepended, jump-to-message, and tracking what is visible.
  - **October 2026:** **Trace** (the steps an agent takes: reasoning, tool calls, sources, plans and subagents, each a line with a status), **Code Block** (code, terminal output, logs and diffs), **Questionnaire** (clarifying questions), and **AI Elements**: 21 copy-in patterns built from those components. The patterns include Chat, Prompt Input, Message, Reasoning, Chain of Thought, Tool, Confirmation, Sources, Inline Citation, Plan, Queue, Task, Subagent, Terminal, Test Results, Stack Trace, Model Selector, Context, Suggestion, Checkpoint and File Tree.
- **Architecture.**
  - Small styled components over headless behaviour (`@shadcn/react`).
  - The patterns are compositions with no package of their own; they render AI SDK message parts.
  - Each pattern exists for Radix, Base UI and React Aria, across eight styles.
  - The Chat pattern takes its markdown renderer from a local `@/components/markdown`.
- **Install and docs.**
  - `npx shadcn add message-scroller message bubble …`
  - Each docs page has a live preview, a code view, and pnpm, npm, yarn and bun commands.
  - Every page also exists as Markdown, so coding agents can read it ("Add the Reasoning pattern from …/reasoning.md to my chat"), and each pattern has a migration prompt for code that came from AI SDK Elements.
  - There is a Next.js chatbot template.
- **RTL.**
  - First-class **layout** support: logical classes, and a `dir` prop on portalled parts.
  - The CLI rewrites physical classes (`migrate rtl`).
  - Nothing in the chat or RTL docs deals with the direction of mixed Arabic and English **content**.

### assistant-ui

- **What it is.** "The frontend library for AI agents": primitives plus a runtime that owns the thread, the stream and the tools.
  - Its home page reports 13.6k GitHub stars and 3.8M weekly downloads.
  - It is MIT-licensed, a Y Combinator company, and sells **Assistant Cloud** (threads, history, titles, feedback, traces).
- **Coverage.** Thread, Composer, Message and message parts, Action Bar, Branch Picker, Chain of Thought (reasoning), Attachments, Suggestions, Thread List, Selection Toolbar, Queue, Error, tool rendering and toolkits, generative UI (JSON-defined), voice (realtime sessions, speech and dictation), and adapters for persistence, feedback, suggestions and attachments.
- **Integrations and platforms.**
  - Runtimes for the AI SDK, LangGraph, LangChain, Mastra, eve, a data stream, an external store, and a custom backend.
  - React, Vue, React Native, and Ink (the terminal).
- **Install and docs.**
  - "Tell your coding agent to install it": a CLI with agent-driven setup, an `llms.txt` index of about 700 Markdown pages, a docs MCP server, and agent skills.
  - It is also a shadcn registry (`@assistant-ui/<name>`), with templates, examples, a playground, a showcase and a changelog.
- **RTL.** A guide: registry components use logical classes and a `direction` component, and templates are converted with shadcn's `migrate rtl`. On content it says, in its own words, that text mixing LTR and RTL content "relies on the browser's bidi algorithm", and suggests wrapping spans in `<bdi>` or `dir="ltr"` yourself.

## Side by side

| | **Hiwar 0.3** | **shadcn/ui chat + AI Elements** | **assistant-ui** |
|---|---|---|---|
| Layout RTL (mirroring) | ✅ logical properties throughout | ✅ first-class, CLI migration | ✅ logical classes + `direction` component |
| **Direction of each paragraph, list and table from its content, while streaming** | ✅ the core feature, tested in both directions | ❌ not addressed | ❌ left to the browser; "pin spans yourself" |
| **Code always LTR inside an RTL reply** | ✅ (D14) | not stated | not stated |
| **Arabic UI strings and screen-reader announcements** | ✅ built in, ar and en | ❌ you write them | ❌ you write them |
| Arabic typography (line height, font tokens) | ✅ | ❌ | ❌ |
| Streaming markdown that does not flicker | ✅ Streamdown + hold-back of half tables, links and citations | ✅ (you bring the renderer) | ✅ |
| Scroll engine | stick to bottom + "Jump to latest" | ✅ anchored turns, restore, prepend, jump to message | ✅ viewport primitives |
| Tool calls | ✅ 4 states, Retry | ✅ Trace, Tool, Terminal, Stack Trace | ✅ + generative UI, toolkits |
| Approvals | ✅ card; Send held while one waits | ✅ Confirmation | ✅ |
| Citations and sources | ✅ markers, preview, list | ✅ Sources, Inline Citation | ✅ |
| Attachments | ✅ picker, paste, drop | ✅ | ✅ + adapters |
| Edit and resend, Retry, Stop | ✅ | partly | ✅ + branches |
| Reasoning, plans, tasks | ❌ | ✅ | ✅ |
| Suggestions, model selector, context meter | ❌ | ✅ | ✅ |
| Thread list, persistence | ❌ | ❌ (template) | ✅ (+ Cloud) |
| Voice, generative UI | ❌ | ❌ | ✅ |
| Backends | AI SDK adapter; plain types for others | AI SDK parts | AI SDK, LangGraph, LangChain, Mastra, custom… |
| Primitives | Radix | Radix, Base UI, React Aria | own |
| Platforms | React (web) | React (web) | React, Vue, React Native, terminal |
| Agent-readable docs (`.md`, `llms.txt`, MCP) | ❌ | ✅ `.md` pages | ✅ all three |
| Published test evidence | ✅ 1,154 tests, axe in ar/en × light/dark, visual baselines | not published | not published |
| License | MIT (from this release) | MIT | MIT |

## What they offer that Hiwar does not

1. **Breadth.** Reasoning, plans, tasks, suggestions, model selection, thread lists, persistence, voice and generative UI. Hiwar covers the core loop only: messages, tools, approvals, citations, attachments, edit, retry and stop.
2. **A better scroll engine.** shadcn's Message Scroller restores saved threads, keeps place when older messages load, and jumps to a message. Hiwar's Thread follows the bottom and offers "Jump to latest".
3. **Choice of primitives and platforms.** Base UI and React Aria (shadcn), and Vue, React Native and the terminal (assistant-ui).
4. **Docs for people and for coding agents.** Docs sites with previews and props, Markdown versions of every page, `llms.txt`, a docs MCP server, templates and examples.
5. **Reach and a team.** Vercel and a funded company stand behind them. Hiwar has one maintainer.

## What Hiwar does particularly well

1. **Mixed Arabic and English content while it streams.** Each block takes its direction from its own text; code stays LTR; numbers and units are isolated; half-arrived markdown is held back so nothing reorders or flickers mid-stream. Both competitors handle the page's direction, not the text's.
2. **Arabic as the first language.** Every label and live announcement ships in Arabic and English. Numbers are formatted through `Intl` (Latin or Arabic digits), and the type scale gives Arabic the line height it needs.
3. **Careful agent states.** Send waits while an approval is pending; stopped and failed replies are marked; a failed tool call offers Retry.
4. **Proof.**
   - 891 unit and 263 end-to-end tests.
   - axe on every story and every demo scenario in four combinations, with 0 violations.
   - Linux visual baselines and mutation-checked tests.
   - Recorded streams (fixtures) drive the demo, Storybook and the tests, so no test calls a model.
5. **Plain props.** The UI imports no AI SDK (an ESLint rule enforces it), so another backend maps into the same small types.

## Where the distinction is meaningful

Only the first two points above are a real technical distinction. A team shipping an Arabic AI product can't get them from either library without doing the work itself. The rest (agent states, tests, plain props) is quality of execution, not something the others can't do.

**The risk:** shadcn/ui could add `dir="auto"` to Bubble and Message. The lead then rests on depth: tables, lists, code, citations, held-back streaming, strings, typography, and the tests that prove it.

## Gaps that matter for a future competitive position

In order:

1. **Working *with* shadcn's chat layer.** The shadcn Chat pattern takes its markdown renderer from `@/components/markdown`. Hiwar's Markdown (with citations and bidi) could fill that slot. Hiwar would then be "the Arabic layer" for the platform most React developers already use, instead of a rival to it.
2. **Reasoning** (a part type and a collapsible view). It is the most common thing both competitors have and Hiwar lacks.
3. **Agent-readable docs:** `llms.txt` and Markdown pages. Developers increasingly install libraries through coding agents.
4. **Scroll restore and prepended history.** These matter once a product keeps threads.
5. **An adapter for a non-AI-SDK backend** (SSE). It would prove "backend-agnostic" rather than claim it.

The prioritised list, with value and size, is in [BACKLOG.md](BACKLOG.md). None of it is in scope for the first public release.

## Sources

- shadcn/ui: [June 2026, Components for Chat Interfaces](https://ui.shadcn.com/docs/changelog/2026-06-chat-components) · [Changelog (October 2026: Trace, Code Block and AI Elements)](https://ui.shadcn.com/docs/changelog) · [AI Elements](https://ui.shadcn.com/docs/ai-elements) · [Chat pattern](https://ui.shadcn.com/docs/ai-elements/base/chat) · [RTL](https://ui.shadcn.com/docs/rtl)
- assistant-ui: [Home](https://www.assistant-ui.com/) · [llms.txt](https://www.assistant-ui.com/llms.txt) · [RTL guide](https://www.assistant-ui.com/docs/guides/rtl)
