# Hiwar: status review, competitors, website and launch readiness

*14 December 2026. Repo facts are from `main` at `ac6eb22`. Competitor facts are from their sites, read on this date; sources are at the end.*

## Update: the owner's decisions (14 December 2026)

This review is kept as written. These decisions replace its §7, §9 and §10:

- **Direction: portfolio-first, open source** (D17). This is neither option B as a long-term product nor option C. Hiwar ships one small, polished public release and then goes into light maintenance. Features wait for real use.
- **MIT license**, copyright 2026 Mohamed Elemshaty. The git history has one author account (the owner's), so there are no other rights holders.
- **D16 accepted.** The owner reviewed the build and the registry install (Thread and Composer install through the shadcn CLI and generate the expected files).
- **The plan is milestone M6** in [TASKS.md](TASKS.md): six tasks, R1–R6, about 1.5 days. Only R1–R5 are blockers worked in the repo; R6 (branch protection, going public, the tag and the release) waits for the owner's explicit approval.
- **The first public version is `0.3.0`** (D18, proposed). It is not 0.4 or 1.0, because the release ships exactly the 0.3 feature set.
- **The website is small and inside the existing app** (D19, proposed): Home in Arabic and English, the existing demo, and docs in English.
- **The competitor analysis is updated** in [COMPETITORS.md](COMPETITORS.md). It is against shadcn/ui's chat components and AI Elements (October 2026: Trace, Code Block and 21 patterns), and against assistant-ui. The deprecated AI SDK Elements site is no longer a reference. The future work is in [BACKLOG.md](BACKLOG.md), kept apart from the release.

Two corrections to §3 below:
- AI Elements now lives inside shadcn/ui as 21 patterns built on the new chat components. "AI SDK Elements" is the old site being deprecated.
- assistant-ui's home page reports 3.8M weekly downloads, not the 490k a third party counted.

## Summary

1. **The plan is done.** All 23 tasks in `docs/TASKS.md` (M0–M5) are merged, deployed and recorded on video. Three small items are left, all yours: decision **D16**, **pinning the repo**, and the original plan's **"Live mode"**, which **D9** moved out of 0.1–0.3. None blocks anything.
2. **Hiwar is at 0.3, "complete and shipped"** as a portfolio project. It is **not launched as a product.** The repo is private, has no license, no versions or changelog, no docs beyond the README, and no users. Its two planned first users, Ask Learn2UX (P3) and Donatella Scout (P4), haven't used it yet.
3. **The field moved under us.** In June–August 2026 shadcn/ui shipped chat components and **took over AI Elements**. The old AI Elements site says it is being deprecated at the end of November 2026. shadcn/ui and assistant-ui now both do **RTL layout** (logical classes, a direction provider). So "RTL support" alone is no longer a reason to pick Hiwar.
4. **What is still ours** is the part they leave to the browser: the direction of **text inside streamed replies**. That means direction per paragraph, list and table while the text arrives; code always LTR; Arabic strings and screen-reader announcements; Arabic typography; and a test suite that proves it in both directions. assistant-ui's own RTL guide says that for mixed Arabic and English text, you rely on the browser's bidi algorithm and pin spans yourself.
5. **Recommendation: no shadcn-sized website yet.** First decide what Hiwar is, then do a short **"0.4 Launch readiness"** milestone (license, public repo, versioning, fresh positioning, docs per component, one real user). Then build a **small docs site inside the existing app**, not a separate product site.

---

## 1. Are all the tasks done?

| Milestone | Tasks | Status |
|---|---|---|
| M0 Foundation | T0.1–T0.4 | ✅ all merged |
| M1 Walking skeleton | T1.1–T1.7 | ✅ all merged; deployed 2026-12-14 |
| M2 Rich content | T2.1–T2.4 | ✅ all merged |
| M3 Agent UI | T3.1–T3.2 | ✅ all merged |
| M4 Composer complete | T4.1–T4.3 | ✅ all merged |
| M5 Quality and ship | T5.1–T5.3 | ✅ all merged; video in PR #27 |

The plan's definition of done (`IMPLEMENTATION_PLAN.md` §5) is met: a live demo and live Storybook, every fixture correct in both directions and both themes, Playwright and axe green in CI, and a number for the CV (891 unit tests, 263 e2e tests, 0 axe violations across ar/en × light/dark).

**Still open (all yours, none blocking):**
- **D16** (`docs/DECISIONS.md`): source links open directly, without the confirmation other links get. It is built that way and has been "Proposed, for review" since T2.3. Approve it or reject it.
- **"Pin the repo"** (plan §4): only works once the repo is public; see §7.
- **Live mode** (plan §4: a real model behind a rate limit): moved out of 0.1–0.3 by D9, and AUDIT R10 says "add later behind a rate limit." It is not owed, but the plan expected it eventually.

**Follow-ups noted during tasks (not tasks):** a height cap for very long tool results; custom cards per tool name; using the AI SDK's tool `title`; editing a message that has files; a card for approvals the server decides itself; reasoning parts (left out on purpose, ARCHITECTURE §4).

**Never checked on real devices** (each task's "Not covered" line says so): a real screen reader (NVDA, VoiceOver), a real iPhone with Safari and its on-screen keyboard, and consumers on Windows or with npm or yarn.

## 2. Where we stand

| Area | State |
|---|---|
| Code | 16 registry items: 5 core pieces (core, theme, provider, text-input, ai-sdk-adapter) and 11 components (thread, message, user-message, markdown, citation, tool-call-card, approval-card, message-actions, attachments, composer, dialog). React 19, Tailwind v4, shadcn `radix-nova` only |
| Quality | 891 unit, 263 e2e, axe matrix, Linux visual baselines, mutation-checked tests, 6 CI jobs, install test into a fresh Next.js app |
| Distribution | A shadcn registry served at `hiwar-mu.vercel.app/r/*.json`; no npm package, no CLI, no versions |
| Docs | README, Storybook, internal docs (ARCHITECTURE, DESIGN, DECISIONS, TASKS, WORKFLOW) |
| Visibility | Private repo, no license, no stars, no users, live demo public |
| Product | Portfolio-grade v1. **Stage: built and shipped, not launched.** |

The honest label is "**release candidate for a portfolio launch**." For a public open-source launch it is about a week of non-feature work away (§7).

## 3. The competitors

### Who is in the space

| Project | What it is | Distribution | Size and backing | RTL and Arabic |
|---|---|---|---|---|
| **shadcn/ui + its AI Elements** | Chat components (MessageScroller, Message, Bubble, Attachment, Marker) and about 21 "AI Elements" patterns built on them: Chat, Prompt Input, Tool, Confirmation, Reasoning, Sources, Inline Citation, Plan, Queue, Task, Terminal, Test Results, Model Selector… | shadcn registry; headless behaviour in `@shadcn/react` | Vercel; 131k GitHub stars | First-class **layout** RTL: the CLI rewrites physical classes to logical ones. Mixed-language **content** isn't addressed |
| **AI Elements (elements.ai-sdk.dev)** | Vercel's earlier library, about 48 components tied to `useChat` | shadcn registry + `ai-elements` CLI | **Being deprecated end of Nov 2026**; replaced by the shadcn/ui patterns above | Inherits shadcn |
| **assistant-ui** | "The frontend library for AI agents": primitives + runtimes (AI SDK, LangGraph, AG-UI, A2A, Google ADK), React, Vue, React Native, Ink (terminal), generative UI, adapters for persistence, attachments, feedback and suggestions | npm packages + shadcn registry + CLI with agent-driven setup | MIT, YC company, paid **assistant-cloud** (threads, history, auth; free → $50/mo → enterprise); about 490k weekly npm downloads by one count | An **RTL guide**: logical classes, `DirectionProvider`. Mixed text "relies on the browser's bidi algorithm" |
| **prompt-kit** | About 20 shadcn-style building blocks: Chat Container, Markdown, Code Block, Message, Prompt Input, Reasoning, Source, Steps, File Upload… | shadcn registry | Community (ibelick); named by InfoQ as a favourite | Not mentioned |
| **shadcn-chatbot-kit** (Blazity), **shadcn-chat**, the **chatcn** projects | Smaller community kits; several unrelated projects share the "chatcn" name | shadcn registry or their own CLI | Small | Not mentioned |
| **CopilotKit** | An agent front-end framework (app actions, shared state) with UI components | npm | Company-backed, heavier | Not the focus |
| **NLUX, Deep Chat, Stream, Syncfusion, Kendo** | Older chat widgets or commercial suites; Syncfusion states RTL support | npm, some paid | Varies | Layout RTL in some; not AI-streaming-specific |

### How they compare with Hiwar

| | Hiwar | shadcn/ui AI Elements | assistant-ui | prompt-kit |
|---|---|---|---|---|
| Streaming markdown that holds still | ✅ Streamdown + hold-back of half tables, citations, links | ✅ | ✅ | ✅ |
| **Direction per block from content, while streaming** | ✅ core feature, tested | ❌ (page-level `dir`) | ❌ (browser bidi; "pin spans yourself") | ❌ |
| Code always LTR inside RTL | ✅ (D14) | not stated | not stated | not stated |
| **Arabic UI strings and announcements built in** | ✅ ar/en | ❌ | not found in docs | ❌ |
| Arabic typography (font, line height) | ✅ tokens | advice only (Noto) | ❌ | ❌ |
| Tool calls | ✅ 4 states, Retry | ✅ Tool, Stack Trace, Terminal | ✅ + generative UI | ✅ Steps |
| Approvals (human in the loop) | ✅ card + Send held while waiting | ✅ Confirmation | ✅ | ❌ |
| Citations | ✅ markers, preview, list | ✅ Inline Citation, Sources | ✅ | ✅ Source |
| Attachments | ✅ picker, paste, drop | ✅ | ✅ adapters | ✅ |
| Edit and resend, Retry, Stop | ✅ | partly (branches) | ✅ branches | ❌ |
| Reasoning / chain of thought | ❌ | ✅ | ✅ | ✅ |
| Thread list, persistence, history | ❌ | ❌ (template) | ✅ (+ Cloud) | ❌ |
| Suggestions, model selector, context meter | ❌ | ✅ | ✅ | ✅ |
| Voice, generative UI | ❌ | ❌ (dropped) | ✅ | ❌ |
| Backends | AI SDK adapter (others map into the types) | AI SDK | AI SDK, LangGraph, AG-UI, A2A, ADK, custom | any (UI only) |
| Primitives | Radix only | Radix, Base UI, React Aria | own primitives | Radix |
| Platforms | React web | React web | React, Vue, React Native, terminal | React web |
| Published test evidence | ✅ unit, e2e, axe matrix in both directions, visual | not published | not published | not published |
| Docs site | ❌ README + Storybook | ✅ | ✅ (+ llms.txt, MCP, agent skills) | ✅ |
| License | ❌ none yet | MIT | MIT | MIT |

## 4. Our advantages (where Hiwar can win)

1. **Bidi content while streaming.** Every competitor treats direction as a page setting and leaves mixed Arabic and English text to the browser. Hiwar decides direction per block from the content, keeps code LTR, and keeps it stable while tokens arrive. This is the one thing a team shipping an Arabic product can't get elsewhere without doing the work themselves.
2. **Arabic-native, not "Arabic supported."** Strings, screen-reader announcements, number formatting through `Intl`, and Arabic line height are built in and designed Arabic-first.
3. **Proof.** 1,154 automated tests, axe in four combinations, visual baselines and mutation-checked tests. None of the competitors publishes anything like it. For Arabic teams, who are used to RTL being an afterthought, the proof *is* the pitch.
4. **Agent states done carefully.** Send is held while an approval waits; replies that stopped or failed are marked; tool calls fail with Retry. These are the same features as the competitors, but with sharper edge cases.
5. **Backend-agnostic types.** Components take plain props and import no AI SDK, so a NestJS SSE backend (P3) fits without the AI SDK.
6. **Recorded fixtures.** Deterministic replies drive the demo, Storybook, tests and screenshots. shadcn has since added a similar scripted `createChat` helper, which shows the idea is right, but Hiwar has an Arabic library of them.

## 5. Our weaknesses (where they are ahead)

1. **Reach and trust.** shadcn/ui (131k stars, Vercel) and assistant-ui (YC, MIT, a company behind it) are defaults. Hiwar has no license, a private repo and one maintainer.
2. **Breadth.** No reasoning, suggestions, model selector, context meter, plan or task views, thread list, persistence, voice or generative UI.
3. **Scroll engine.** shadcn's MessageScroller handles anchored turns, restoring saved threads, prepended history and jump-to-message. Hiwar's Thread does stick-to-bottom and "Jump to latest" only.
4. **Compatibility.** React 19 + Tailwind v4 + shadcn `radix-nova` only. shadcn now ships Radix, Base UI and React Aria variants; assistant-ui also covers Vue, React Native and the terminal.
5. **Docs and developer experience.** No docs site, no props tables, no per-component install pages, no `llms.txt`, no MCP or agent skills (assistant-ui has all three; agents now install libraries for people), no CLI.
6. **Positioning is out of date.** The README compares Hiwar to AI Elements at `elements.ai-sdk.dev`, which is being deprecated, and describes assistant-ui's RTL from an older page.
7. **Moat risk.** shadcn could add per-block `dir="auto"` to its Message or Bubble one day. Our lead is in depth (streaming, code, tables, citations, strings, tests), not in an idea nobody else can copy.

## 6. Current gaps

**Product and code**
- A **NestJS SSE adapter** (plan "After v1", P3): it would prove "backend-agnostic" instead of claiming it.
- **Reasoning part** (left out on purpose): the most common gap against every competitor.
- **Compatibility with shadcn's new chat layer:** at least a guide for using Hiwar's Markdown, citations and strings inside shadcn's Message, Bubble and MessageScroller. That turns the biggest competitor into a host.
- Long-thread **performance**: memoised messages and throttled rendering are designed in (ARCHITECTURE), but nothing measures a 200-message thread or bundle size.
- Each registry item installed **on its own** (today only the chain of three is tested).

**Release infrastructure**
- **License** (MIT is the norm here), CONTRIBUTING, SECURITY, code of conduct, issue templates.
- **Versions and a changelog** (registry items have no version; consumers can't tell what changed).
- **Branch protection** and required checks on `main` (also relevant given the tampering earlier this month).

**Docs**
- Per-component pages: what it does, live preview, install command, props, accessibility notes, ar/en examples.
- Guides: "Use Hiwar with the AI SDK", "with your own backend (SSE)", "with shadcn's MessageScroller", "Theming", "Writing fixtures".
- `llms.txt` and markdown versions of docs pages, so coding agents can install Hiwar.

**Verification**
- One pass with NVDA and VoiceOver, and one on a real iPhone with Safari.
- A first real consumer (P3 Ask Learn2UX).

## 7. Production readiness: what "launch" needs

"Production-ready" means a stranger can install it, trust it, get help and upgrade it. Proposed **0.4 Launch readiness**, in order:

| # | Item | Why | Size |
|---|---|---|---|
| 1 | **Decide what Hiwar is** (see §9) | Everything below depends on it | talk |
| 2 | Decide **D16** | A decision left open | minutes |
| 3 | **MIT license**, CONTRIBUTING, SECURITY, templates | Nobody can legally use it today | S |
| 4 | Branch protection + required checks, then **make the repo public** and pin it | The plan's last line; needed for the CV | S |
| 5 | **Rewrite the positioning** in the README: drop the AI Elements comparison, compare to shadcn/ui's chat layer and assistant-ui honestly, lead with per-block bidi | Current text is out of date | S |
| 6 | **Versions + CHANGELOG** for registry items; a release tag `v0.4.0` | Consumers need to know what changed | S |
| 7 | **Install test per item** (16, not 3) and on npm as well as pnpm | Each item claims it installs alone | M |
| 8 | **Screen reader + real iPhone pass**, fixing what it finds | Claimed in the README, never checked by a human | M |
| 9 | **Docs pages per component** + 3–4 guides + `llms.txt` | Developers judge a library by its docs | L |
| 10 | **First real user: P3 with a NestJS SSE adapter** | Proof it works outside its own demo | L |

Items 3–6 are about two evenings; 7–8 about two more; 9–10 are the real work.

## 8. The website

### What the reference sites do

| Site | Top navigation | Notable |
|---|---|---|
| shadcn/ui | Docs · Components · Blocks · Charts · Directory · Create | Live preview + code tabs on every page; one install command per component; RTL and AI Elements as docs sections |
| assistant-ui | Components · Docs · Elements · Design · Examples · Playground · Showcase · Changelog · Pricing | `llms.txt`, docs MCP endpoint, agent skills; "tell your coding agent to install it" |
| AI SDK | Docs · Providers · Recipes · Tools Registry · Templates · Showcase · Playground | Docs split into Core and UI; recipes for common jobs |
| prompt-kit | Get started → a sidebar of about 20 components | Simple: one page per component with preview, install, props |
| AI Elements (old) | Docs · Components · Examples | Hero with a live, composed demo; "Get started quickly" examples |

The common shape is a **hero with a live demo**, **Docs** (introduction, installation, guides), **Components** (one page each: preview ⇄ code, install, usage, props, accessibility), and **Examples**. Changelog, showcase and playground come later, once there are versions and users.

### Is it time?

**Not for a big, separate site. Yes for a small docs section, after 0.4 items 1–6.** Reasons:
- A website brings people to a repo they can't open (private) and code they can't legally use (no license). Fix those first.
- The positioning has to change (§5.6) before it goes on a homepage.
- Hiwar already has most of the content: the live demo is the "Demo" page, Storybook has every component, and the README has the install steps. The work is turning these into docs pages, not inventing them.
- One maintainer can't run a product site, Storybook and the kit. Put the docs **inside the existing Next.js app** (same deploy, same tests, same registry), using a docs framework (e.g. Fumadocs or Nextra) or plain MDX routes.

### Proposed structure (bilingual, Arabic first)

```
/            Home: one line ("Arabic-first components for AI chat"), the video or a live
             thread streaming mixed Arabic and English, 3 proofs (per-block direction,
             tests, a11y), install command, "Works with shadcn/ui and the AI SDK"
/demo        The current demo, the 13 scenarios (already exists)
/docs        Introduction · Why Hiwar (bidi explained with before/after) · Installation ·
             Theming · Strings and locales · Accessibility · Testing with fixtures
/docs/components/<name>   Preview ⇄ code (ar/en, light/dark toggles), install command,
             usage, props table, a11y notes; one page per component (11)
/docs/guides AI SDK · Your own backend (SSE) · Inside shadcn's MessageScroller · Next.js
/examples    Full pages to copy: support bot, RAG with citations, agent with approvals
/storybook   (exists)
/r           (exists) registry
/llms.txt    For coding agents
```

Same URL in `/ar/...` and `/en/...` like the demo. Every docs page is itself the strongest demo: a docs site that reads perfectly in Arabic is the pitch.

## 9. The decision to make first

Hiwar can be one of three things. Each needs different next steps.

| Option | What it means | Next steps | Effort |
|---|---|---|---|
| **A. Portfolio piece** | It proves your skills; you maintain it lightly | 0.4 items 2–5, then P3 uses it | ~1 week |
| **B. Focused open-source library: "the Arabic layer for AI chat"** *(recommended)* | Don't chase assistant-ui's breadth. Own bidi content, Arabic strings and typography, and tested agent states, and work *with* shadcn's chat layer | All of 0.4, then the small docs site, then reasoning + the SSE adapter | ~3–5 weeks of evenings and weekends |
| **C. Full competitor to assistant-ui** | Runtimes, persistence, many platforms, a cloud | A team and a business model | Months; not realistic for one person |

**Why B:** it plays to the one real gap in the market (no competitor gets mixed Arabic and English text right while it streams, or proves it), it stays small enough for one person, and it is the strongest FDE story: you found a gap, built for a market the big tools treat as an afterthought, proved it with tests, and integrated with the platform leader instead of fighting it.

## 10. Recommended next steps

1. **You decide:** A, B or C; and D16.
2. **0.4 part 1 (small PRs):** license and community files → README positioning → versions and changelog → branch protection, then go public and pin.
3. **0.4 part 2:** install test per item; screen reader and iPhone pass.
4. **P3:** NestJS SSE adapter, and Ask Learn2UX as the first real user.
5. **Docs section** in the app (structure in §8), then announce.
6. **Then features**, in order of how often competitors' users need them: reasoning → suggestions → a guide or adapter for shadcn's MessageScroller → long-thread performance.

## Sources

- shadcn/ui, [June 2026 – Components for Chat Interfaces](https://ui.shadcn.com/docs/changelog/2026-06-chat-components), [AI Elements](https://ui.shadcn.com/docs/ai-elements), [Chat](https://ui.shadcn.com/docs/ai-elements/base/chat), [RTL](https://ui.shadcn.com/docs/rtl), [home](https://ui.shadcn.com/)
- InfoQ, [shadcn Brings Conversational Primitives to shadcn/ui](https://www.infoq.com/news/2026/08/shadcn-conversational-primitives/) (17 Aug 2026)
- AI Elements, [home with deprecation notice](https://elements.ai-sdk.dev/), [llms.txt](https://elements.ai-sdk.dev/llms.txt), [GitHub](https://github.com/vercel/ai-elements)
- assistant-ui, [home](https://www.assistant-ui.com/), [llms.txt](https://www.assistant-ui.com/llms.txt), [RTL guide](https://www.assistant-ui.com/docs/guides/rtl.md), [pricing](https://www.assistant-ui.com/pricing), [npm](https://www.npmjs.com/package/@assistant-ui/react)
- [prompt-kit](https://www.prompt-kit.com/), [AI SDK](https://ai-sdk.dev/)
- chatcn listings: [21st.dev](https://21st.dev/@aadixc0de/library/chatcn), [jqueryscript](https://next.jqueryscript.net/shadcn-ui/chat-ui-components)
- Overviews (opinion): [DEV: evaluating every AI chat UI library in 2026](https://dev.to/alexander_lukashov/i-evaluated-every-ai-chat-ui-library-in-2026-heres-what-i-found-and-what-i-built-4p10), [LogRocket comparison](https://blog.logrocket.com/react-spectrum-vs-vercel-ai-elements-copilotkit-ai-chat/), [designrevision: assistant-ui alternatives](https://designrevision.com/alternatives/assistant-ui)
- Arabic chat references: [majlis-chat](https://github.com/hw-1995/majlis-chat), [shura](https://github.com/ahmadmhmdsy/shura)
