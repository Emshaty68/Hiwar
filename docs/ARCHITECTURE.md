# Hiwar architecture

Status: **approved 2026-11-30** (D1–D13) · Keep this file updated whenever the architecture changes.

## 1. Shape of the repo

One Next.js app. It is the demo, it hosts Storybook's source, and it serves the registry JSON. There's no monorepo and no npm package.

```
hiwar/
├─ registry/hiwar/            ← THE KIT: everything that gets copied into other apps
│  ├─ core/                   ← plain TypeScript, no React, no AI SDK
│  │  ├─ types.ts             HiwarMessage, HiwarPart, statuses
│  │  ├─ direction.ts         detectDirection / strongDirection: majority of strong chars, ignores code/URLs
│  │  ├─ format.ts            Intl helpers: numbers (Latin digits by default), dates, file sizes, plurals
│  │  ├─ first-sentence.ts    a reply's first sentence as plain text, announced when it ends (AUDIT M11)
│  │  ├─ copy-text.ts         what Copy puts on the clipboard: a reply's markdown, then its sources (T2.4)
│  │  ├─ safe-href.ts         http(s) or nothing: the one rule for a source's address becoming a link
│  │  ├─ approval.ts          pendingApprovals / hasPendingApproval: the latest reply's unanswered requests (T5.1)
│  │  └─ strings.ts           UI strings for ar / en
│  ├─ ui/                     ← React components; props in, callbacks out; no AI SDK import
│  │  ├─ hiwar-provider.tsx   locale, dir, strings, Radix DirectionProvider
│  │  ├─ thread.tsx           scroll container (use-stick-to-bottom), Jump to latest, empty state, live region
│  │  ├─ message.tsx          user bubble or assistant document; status line (waiting / stopped / error);
│  │  │                       memoised by content, so only the streaming message re-renders (AUDIT M8)
│  │  ├─ message-actions.tsx  the row under a reply: Copy, Retry (latest reply only), sources chip (T2.4)
│  │  ├─ markdown.tsx         Streamdown wrapper: dir="auto" + per-element dir plugin, code plugin config,
│  │  │                       citation plugin, image placeholder, accessible link dialog, translations
│  │  ├─ code-highlighting.ts Shiki (@streamdown/code) with Hiwar's theme of CSS variables; markdown.tsx
│  │  │                       imports it at the first code fence, so it is a chunk of its own (T2.1)
│  │  ├─ rehype-dir.ts        sets dir on p/li/h*/blockquote in streaming mode too (spike A1);
│  │  │                       isolates table-cell text whose direction differs from the table's (A2)
│  │  ├─ hold-back.ts         unfinished syntax at the end of a streaming reply stays hidden (runs before remend)
│  │  ├─ rehype-citations.ts  `[n]` in prose → <hiwar-citation>, after sanitize; markdown.tsx renders it as a
│  │  │                       CitationMarker when the message has source n, else as the text (AUDIT M7)
│  │  ├─ rehype-blocked-links.ts the sanitizer's "[blocked]" span → <hiwar-blocked-link>, labelled in the
│  │  │                       UI's language by markdown.tsx (T5.1)
│  │  ├─ tool-call-card.tsx
│  │  ├─ approval-card.tsx
│  │  ├─ citation.tsx         CitationMarker + CitationPreview (Radix popover), SourcesButton (the chip)
│  │  │                       and the SourceList it opens under a reply
│  │  ├─ dialog.tsx           shadcn Dialog, moved here from components/ui so the registry ships it (T5.2)
│  │  ├─ composer.tsx         auto-growing textarea (dir from detectDirection), Enter / Shift+Enter / IME,
│  │  │                       send ↔ stop; paperclip, paste and drop for files (T4.2)
│  │  ├─ attachments.tsx      useAttachments (checks files, owns the preview object URLs) + the chips
│  │  └─ use-enter-to-send.ts whether Enter sends: yes, except on a touch screen (T4.3); isSendKey
│  └─ adapters/
│     └─ ai-sdk/              ← the ONLY folder that imports 'ai' or '@ai-sdk/react'
│        ├─ to-hiwar.ts       UIMessage → HiwarMessage (pure function, unit-tested)
│        └─ use-hiwar-chat.ts useChat → { messages, status, send, stop, retry, edit, approve, reject }
├─ app/                       ← demo app
│  ├─ [locale]/layout.tsx     <html lang dir> for the locale
│  ├─ [locale]/page.tsx       demo page: gives the client each scenario's title, question and language
│  ├─ [locale]/chat-demo.tsx  header with the scenario picker, language switch and theme switch; one conversation per scenario
│  ├─ [locale]/theme.ts       THEME_KEY and the head script that sets `.dark` before first paint: saved choice, else the OS (T5.3)
│  ├─ [locale]/theme-switch.tsx  the header's light/dark toggle button (aria-pressed), saved in localStorage
│  └─ api/chat/route.ts       replays a fixture as an AI SDK UI message stream
├─ fixtures/                  ← scripted streams, shared by demo, stories and tests
├─ e2e/                       ← Playwright specs (behaviour, axe, screenshots)
├─ registry.json              ← the registry: 16 items, files and dependencies, written by hand (T5.2)
├─ scripts/                   registry.test.ts (keeps registry.json honest), registry-install-check.mjs, deploy-check.mjs,
│                             check-links.ts (+ test), readme-screenshots.mjs
├─ vercel.json                ← buildCommand: pnpm build:deploy (registry → /r, Storybook → /storybook, demo)
├─ docs/images/               ← the README's screenshots, retaken with `pnpm screenshots`
└─ public/                    ← r/ (registry JSON) and storybook/ (the built Storybook): both generated by `pnpm build:deploy`, git-ignored
```

Unit tests sit next to their file (`direction.test.ts`). Stories sit next to their component (`tool-call-card.stories.tsx`); the fixture gallery sits with the fixtures (§7).

## 2. Dependency rule

```
core  ←  ui  ←  adapters/ai-sdk  ←  app
```

- `core` imports nothing from React or the AI SDK.
- `ui` imports `core`, React, Streamdown, Radix and shadcn primitives. **Never** `ai` or `@ai-sdk/*`.
- `adapters/ai-sdk` imports `core` and the AI SDK.
- `app` can import everything.

Enforced with ESLint `no-restricted-imports` per folder. It costs one config block and stops the most likely architecture drift.

## 3. Data flow (demo and P3)

```
 Composer ──send(text, files)──▶ useHiwarChat ──▶ useChat (AI SDK) ──POST──▶ /api/chat   (demo: fixture replay)
                                      ▲                                    or NestJS     (P3: streamText + pipeUIMessageStreamToResponse)
                                      │                                          │
   Thread ◀── HiwarMessage[] ◀── toHiwar(UIMessage[]) ◀──── SSE: UI message stream chunks
     │
     ├─ ApprovalCard ──approve(id)/reject(id, reason)──▶ useHiwarChat ──▶ addToolApprovalResponse + auto-continue
     └─ Stop ──stop()──▶ aborts fetch (server must pass the abort signal to the model)
```

The components only ever see `HiwarMessage[]` plus callbacks. You can render them from a fixture, a test, Storybook, or a different backend without touching the AI SDK.

## 4. Message model

**Source of truth: [`registry/hiwar/core/types.ts`](../registry/hiwar/core/types.ts)** (T1.1). The sketch below shows the shape; the code also exports each part type (`HiwarTextPart`, `HiwarToolPart`, …), `Locale`, `NumberingSystem` and the shared `HiwarChat` interface from §6.

Also in `core/` since T1.1 (and `attachments.ts` since T4.2: `checkFiles` judges files by type, size and count; the defaults are images, PDF and text, 4 MB, 5 files):
- `direction.ts`: `detectDirection(text, fallback)`. Majority of letters, ties go to the first letter; code, URLs, link targets, e-mails and HTML tags are ignored. `tests/direction-parity.test.ts` checks it agrees with Streamdown on plain prose.
- `format.ts`: `formatNumber`, `formatFileSize` (Arabic always long unit names: the short ones are "م.ب"; English short except bytes), `pluralCategory`, `localeTag` (always pins `-u-nu-latn` or `-u-nu-arab`: plain `ar-EG`/`ar-SA` default to Arabic-Indic digits).
- `strings.ts`: `createStrings(locale, { numberingSystem, overrides })` → all UI strings, with plural-aware counts.
- `first-sentence.ts` (T1.5): `firstSentence(markdown, locale)`, the first sentence as plain text (markup, code blocks and tables left out), which the Thread's live region announces with "Reply finished".
- `copy-text.ts` (T2.4): `copyText(parts, strings)`, what Copy puts on the clipboard: the reply's text parts as written (markdown), a blank line apart, then its sources as a numbered list under "2 sources:" / "مصدران:", each a markdown link when its address is http(s).
- `safe-href.ts` (T2.3, moved to core in T2.4): `safeHref(url)`, the URL when it is http(s), else nothing. Both the source list and Copy use it, so nothing else ever becomes a link.

```ts
export type Dir = 'ltr' | 'rtl';
export type HiwarRole = 'user' | 'assistant';
export type HiwarStatus = 'streaming' | 'complete' | 'stopped' | 'error';

export interface HiwarMessage {
  id: string;
  role: HiwarRole;
  status: HiwarStatus;
  parts: HiwarPart[];
  error?: { message: string; retryable: boolean };
}

export type HiwarPart =
  | { type: 'text'; text: string }
  | { type: 'tool'; id: string; name: string; state: ToolState;
      input?: unknown; output?: unknown; errorText?: string; approval?: Approval }
  | { type: 'source'; index: number; id: string; title: string;
      url?: string; snippet?: string; locator?: string }   // locator = "Lesson 4 §2"
  | { type: 'file'; id: string; name: string; mediaType: string; size?: number; url?: string };

export type ToolState =
  | 'input-streaming' | 'running' | 'awaiting-approval' | 'done' | 'error' | 'denied';

export interface Approval {
  id: string;
  requestReason?: string;
  decision?: 'approved' | 'rejected';
  reason?: string;
  decidedAt?: string;
}
```

Deliberately left out of v1: reasoning parts, custom `data-*` parts, per-message metadata. The adapter drops unknown parts and, in development, logs them.

**Citations (T2.3).** `[n]` in a reply cites the message's source part with `index` n: 1-based, in the order the sources arrived (`toHiwar` numbers them). `[1]`–`[99]`, in Latin or Arabic-Indic digits, in prose only: never in code or link text. A `[n]` with no source n stays text, and becomes a marker as soon as that source arrives. Only `http(s)` URLs become links.

**Mapping from AI SDK tool states.** Verified in T1.3 against `node_modules/ai/docs` and the typings of `ai@7.0.185` / `@ai-sdk/react@4.0.190`; implemented in `adapters/ai-sdk/to-hiwar.ts`. Tool parts are typed `tool-<name>` (static) or `dynamic-tool` with `toolName`.

| AI SDK `part.state` | Hiwar `ToolState` | Card shown |
|---|---|---|
| `input-streaming` | `input-streaming` | ToolCallCard · running |
| `input-available` | `running` | ToolCallCard · running |
| `approval-requested` | `awaiting-approval` | ApprovalCard · pending (shows `approval.requestReason`) |
| `approval-requested`, `isAutomatic: true` | `running` | ToolCallCard · running (T3.2: the server decides these itself, so there is no `approval` and no ApprovalCard) |
| `approval-responded`, `approved: true` | `running` | ApprovalCard · approved + ToolCallCard · running |
| `approval-responded`, `approved: false` | `denied` | ApprovalCard · rejected (until the server sends `output-denied`) |
| `output-denied` | `denied` | ApprovalCard · rejected |
| `output-available` | `done` | ToolCallCard · done |
| `output-error` | `error` | ToolCallCard · failed |

`part.approval` is `{ id, approved?, reason?, requestReason?, isAutomatic? }` → Hiwar `Approval { id, requestReason?, decision?, reason?, decidedAt? }`. The SDK has no time for a decision, so `decidedAt` comes from the hook (below) through `toHiwar`'s `decidedAt` option, a map of approval id → ISO time, and only for a part that has been answered. An approval with `isAutomatic: true` maps to no `Approval` at all; a request that was automatic and then denied is `denied` with no card.

**An approval's card (T3.2).** A call with an `approval` draws an ApprovalCard first and, when the call has a card of its own (`running`, `done`, `error`), its ToolCallCard after it; a denied call has the ApprovalCard alone. The ApprovalCard stays once decided, locked, as the record of what was asked and answered. `Message` gives `onApprove` and `onReject` to it only once the reply has ended (also when it was stopped or failed), and `Thread` gives them to the latest reply only, like Retry: a request in an earlier reply, or with a question asked after it, shows what was asked and nothing to press.

**Editing a message (T4.1).** `UserMessage` draws the user's bubble and, when `Message` gives it `onEdit`, an Edit button under it; pressed, a box replaces the bubble and sends the new text through `onEdit(messageId, text)`. `Thread` gives `onEdit` to every user message, but only while no message is streaming (a reply on its way would collide with the new question), and a box that is open closes when a reply starts. Sending the edit drops everything after that message, which is the point of the feature: unlike Retry, it is not limited to the latest message. A message with several text parts is edited as one text, the parts joined by a blank line, and a message with no text has no Edit.

**`useChat` names used by `useHiwarChat`** (v7; several changed since v5):

| Need | v7 API |
|---|---|
| Throttle re-renders while streaming | `throttle` (ms). Not `experimental_throttle`. Hiwar default 50. |
| Know a reply was stopped | `onFinish({ message, messages, isAbort })` → message status `stopped`. Stopped before its first chunk, `message` isn't in `messages`: the hook records the question it answers instead. Retry and edit forget both for the replies they replace |
| Know a reply failed (T2.4) | `onFinish({ isError })` → message status `error`, with the error `onError(error)` gave just before. Recorded the same two ways as a stop, and forgotten the same way. `useChat` keeps only its latest error and clears it with the next request, so without this a reply that failed mid-way looked complete after the next question, and one that failed before its first chunk disappeared |
| Retry | `regenerate({ messageId? })` |
| Edit a user message (T4.1) | `sendMessage({ text, messageId })` replaces it, drops every message after it and asks for a new reply. `useHiwarChat.edit` (T1.3) forgets the stopped and failed marks of the replies it drops. The request is `{ id, messages, trigger: 'submit-message', messageId }` with the edited message last, so the replay route plays its fixture as for any question. A message that has files (T4.2) has no Edit, since only the text would be sent |
| Approve / reject | `addToolApprovalResponse({ id, approved, reason? })`, which acts on the first part in `approval-requested` with that id, in any message, and on nothing else. The hook (T3.2) finds that reply itself first and does nothing when it finds none, or when the approval is automatic (the SDK does not check `isAutomatic`). It notes the time in `decidedAt` (this device's clock, read when the button is pressed; the first answer's time stays; not kept across a reload, so the card then says just "Approved"), and forgets the reply's stopped or failed mark, since the answer continues it |
| Continue after a decision | `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses`. The request is `{ id, messages, trigger: 'submit-message', messageId }`, whose last message is the assistant message that asked, with its part answered. The continuation is added to that message **by id**: a server whose `start` chunk carries another id makes the reply show twice (checked by a test) |
| Chat status | `'submitted' \| 'streaming' \| 'ready' \| 'error'` → `HiwarChat.status` `streaming` / `idle` / `error` |

**Replies with nothing to show yet (T1.5).** `useChat` adds a reply's message only with its first chunk. So that every state has a message to show on, `toHiwar` adds an empty assistant message (id `<question id>-reply`, no parts) after the last question while the first chunk is awaited (`streaming`) or when the request failed before any reply (`error`), and after any question whose reply was stopped (`stopped`) or failed (`error`, with its error, T2.4) before it began. `retry(id)` on one of these retries the question it answers. The contract is written on `HiwarChat.messages` in `core/types.ts`, so the SSE adapter (§6) must keep it too.

## 5. Direction and language

| Layer | Who decides | How |
|---|---|---|
| Page (`<html lang dir>`) | The app | From the route locale (`/ar`, `/en`) |
| Hiwar chrome (buttons, labels, layout) | `HiwarProvider` | `locale` + `dir` props; logical CSS only (`ms-*`, `pe-*`, `start-*`, `text-start`). `Thread` and `Composer` put `dir` and `lang` on their own roots, so they are right inside a page of the other direction |
| User messages | `detectDirection` per paragraph | The bubble stays on the end side of the UI; its text takes its own direction (`useEffect: اشرح…` is RTL even in an English UI) |
| Markdown blocks | Streamdown `dir="auto"` + `rehype-dir.ts` | Per paragraph, list item, heading and quote, by the majority of strong characters; code excluded. Streamdown alone does this only per top-level block while streaming (spike Q2). |
| Tables | One direction per table (`rehype-dir.ts`) | Cells get no `dir` of their own, so every column aligns to the table's start. Cell text whose direction differs from the table's is wrapped in an isolating `<span dir>`. (Spike A2 proposed `unicode-bidi: plaintext` on cells; in Chromium that aligns each cell to its own direction, so T1.4 uses spans.) |
| Code (blocks and inline) | Fixed | Always LTR, isolated. Code blocks are LTR **including their header** (D14). |
| Composer text | `detectDirection` on input | Same rule as markdown, so what you type and what you read agree. While the box is empty it takes the UI direction, so the placeholder reads right |
| Numbers, dates, plurals, units | `core/format.ts` | `Intl.*` with `-u-nu-latn` by default; `<HiwarProvider numberingSystem="latn" \| "arab">` overrides it (D7). Sizes and units use `Intl.NumberFormat` unit style (`10 ميغابايت`), never a raw `10 MB` inside Arabic text. |

**Known limit, seen in T2.2's screenshots:** the rule counts letters, so long English identifiers can outvote a short Arabic sentence. The question in `ar-latin-start`, "ما الفرق بين useEffect و useLayoutEffect؟" (11 Arabic letters, 24 Latin), comes out LTR, and so does the table cell "useEffect بالتفصيل" in `ar-table` (8 to 9). An Arabic reader then meets the words in the wrong order. Not changed yet; the visual baselines show it as it is.

## 6. Generic SSE adapter (documented, **not implemented in v1**, per D3)

**When to build it:** only when a backend can't send the AI SDK UI message stream. P3's NestJS server is planned to use `streamText` + `pipeUIMessageStreamToResponse`, so it shouldn't be needed. Building it needs no change to `core/` or `ui/`: that's the test that the architecture is right.

**Where it would live:** `registry/hiwar/adapters/sse/` with the same boundary rule as the AI SDK adapter (only it parses the wire format).

**Wire format (expected interface).** One JSON object per SSE `data:` line. The stream ends with `data: [DONE]`.

```ts
export type HiwarEvent =
  | { type: 'message-start'; messageId: string }
  | { type: 'text-delta'; messageId: string; delta: string }
  | { type: 'tool-start'; messageId: string; toolCallId: string; name: string }
  | { type: 'tool-input'; toolCallId: string; input: unknown }
  | { type: 'approval-request'; toolCallId: string; approvalId: string }
  | { type: 'tool-result'; toolCallId: string; output: unknown }
  | { type: 'tool-error'; toolCallId: string; errorText: string }
  | { type: 'source'; messageId: string; source: { index: number; id: string; title: string; url?: string; snippet?: string; locator?: string } }
  | { type: 'message-end'; messageId: string }
  | { type: 'error'; message: string; retryable: boolean };
```

**Functions it would export:**

```ts
// Pure and synchronous: easy to test with the same fixtures as everything else.
export function reduceHiwarEvent(messages: HiwarMessage[], event: HiwarEvent): HiwarMessage[];

// Same return shape as useHiwarChat, so screens don't care which adapter is used.
export function useHiwarStream(options: {
  url: string;
  headers?: Record<string, string>;
  body?: (messages: HiwarMessage[]) => unknown;   // request body builder
  onApprove?: (approvalId: string, approved: boolean, reason?: string) => Promise<void>;
}): HiwarChat;

export interface HiwarChat {
  messages: HiwarMessage[];
  status: 'idle' | 'streaming' | 'error';
  send(text: string, files?: File[]): void;
  stop(): void;                          // AbortController; message becomes status 'stopped'
  retry(messageId?: string): void;
  edit(messageId: string, text: string): void;
  approve(approvalId: string): void;
  reject(approvalId: string, reason?: string): void;
}
```

`HiwarChat` is also the return type of `useHiwarChat` (the AI SDK adapter), so it's defined once in `core/types.ts` in T1.1. Only the `HiwarEvent` type and the `adapters/sse/` folder wait.

## 7. Fixtures

A fixture is one scripted reply, stored as AI SDK UI message stream chunks (`fixtures/*.ts`), plus metadata (name, locale, what it tests).

- **Demo / e2e:** `POST /api/chat?scenario=<id>&delay=<ms>` (`app/api/chat/route.ts`) replays the chunks with the AI SDK's `simulateReadableStream` + `createUIMessageStreamResponse`, so the real `useChat` → adapter → UI path is exercised. `delay` is 0–2000 ms (default 0); unknown scenario or bad delay → 400 with the list of scenarios. Each reply gets its own message id, `msg-<scenario>-<random>` (T1.7); the demo page asks for `delay=80`. Of the request body two things are read. The `trigger` (T2.4): a retry (`regenerate-message`) replays the fixture's `retry` when it has one, so `ar-error` fails when asked and succeeds when retried. And the last message (T3.2): when it is an assistant message with a tool part in `approval-responded`, the answer to a request for approval, the route replays the fixture's `continuation` for that answer, under the id of the message that asked (a new id would show the reply twice, §4). Anything else, a body that is not JSON or an id that is not a sensible one, replays the fixture itself. A request for approval gets the reply's random part on its id (`<approval id>-<random>`), as the message id does: the SDK answers the first request it finds by id, so one scenario asked twice would otherwise answer the first request from the second one's buttons.
- **Stories / unit tests:** `fixtures/fold.ts` folds the same chunks with the AI SDK's `readUIMessageStream` into the final `UIMessage`; `fold(chunks, { upTo: n })` gives a mid-stream snapshot, and `fold(chunks, { from })` continues a message, as the SDK does after an approval (T3.2). The adapter (T1.3) turns that into a `HiwarMessage`.
- **Visual:** the story `Hiwar/Fixtures` (`fixtures/fixtures.stories.tsx`) shows each fixture as the demo does once the reply has ended: the question, then the reply, folded and mapped by `toHiwar`, with status `error` when the chunks end in an `error` chunk (as `useChat` ends such a reply). `e2e/visual/` takes a screenshot of it per direction (T2.2, docs/TESTING.md "Visual tests"). The story lives in `fixtures/` because `ui/` may not import the adapter. `Message` draws text, sources (T2.3), tool calls (T3.1) and approval requests (T3.2); the story gives Approve and Reject to the latest reply, as the demo does, so the approval fixtures show their buttons. Pressing them there does nothing: the answers need the hook.
- **Building fixtures:** `fixtures/build.ts`. `textReplyChunks()` produces the protocol sequence of a text-only reply (start → start-step → text-start → text-delta… → text-end → finish-step → finish) with fixed-size deltas, split by code point. For fixtures that write their steps out, `textChunks()` gives one text part (text-start → deltas → text-end) and `toolInputChunks()` one tool call's input (tool-input-start → tool-input-delta… → tool-input-available). `fixtures.test.ts` checks that every fixture follows the protocol: `start` first with the message id `msg-<id>`, steps and text parts opened and closed in order, `finish` last (`error` for `ar-error`).
- **Continuations (T3.2).** A fixture that ends at a request for approval has a `continuation` for each answer: `{ reply, chunks }`, the stream that follows. It starts with `start` (the route puts the asking message's id in it) and the outcome of the call (`tool-output-available`, or `tool-output-denied` after a no) before any step, then one step that says what happened. `fixtures.test.ts` folds each onto the answered reply, as the SDK does: same message id, the call becomes `done` or `denied`, nothing left waiting, the closing text last.

| v1 fixture | Id | What it holds | Built in |
|---|---|---|---|
| Pure Arabic | `ar-basic` | Paragraphs, a list, inline code | T1.2 |
| Pure English | `en-basic` | The same in English, with an Arabic phrase | T1.2 |
| Arabic + code block | `ar-code` | A `tsx` block with an Arabic comment | T1.2 |
| Mixed lines starting with Latin | `ar-latin-start` | Arabic heading, paragraphs, list items and bold text that each start with an English word | T2.2 |
| RTL table | `ar-table` | Arabic headers, a cell all in English, a cell that mixes both | T2.2 |
| Nested list | `ar-nested-list` | A numbered list with bullets two levels deep and inline code | T2.2 |
| Tool call (done) | `ar-tool` | Text, `searchLessons` with its input and output, then the answer in a second step | T2.2 |
| Tool call (error) | `en-tool-error` | `getDeploymentStatus` fails (`tool-output-error`), then the reply explains | T2.2 |
| Approval | `ar-approval` | `deleteDrafts` waits for approval (`tool-approval-request`); a continuation for yes (the drafts are deleted) and one for no (nothing was) | T2.2, T3.2 |
| Approval (English) | `en-approval` | A finished `search_talent`, a few words, then `send_outreach` waits for approval, with the reason the server gives; a continuation for yes and one for no | T3.2 |
| Citations | `ar-citations` | Two `source-url` parts, and `[1]`, `[1][2]`, `[2]` in the text | T2.2 |
| Error mid-stream | `ar-error` | Text that stops mid-sentence, then an `error` chunk; its `retry` is the whole reply (T2.4) | T2.2 |
| Unclosed code fence | `ar-unclosed-fence` | A `tsx` block whose fence never closes, finished with `finishReason: 'length'` | T2.2 |

## 8. Distribution

`registry.json` lists one item per component (16: `core`, `theme`, `provider`, `dialog`, `citation`, `markdown`, `tool-call-card`, `approval-card`, `message-actions`, `text-input`, `user-message`, `attachments`, `message`, `thread`, `composer`, `ai-sdk-adapter`), with `dependencies` (npm, pinned to the versions this repo tests) and `registryDependencies` (shadcn primitives and other Hiwar items). `shadcn build` writes `public/r/*.json`, so the deployed demo is the registry.

**Where the files land (T5.2):** every file is a `registry:file` with a `target` that keeps this repo's folder shape: `components/hiwar/{core,ui,adapters/ai-sdk}/`. The files import each other with relative paths, so a consumer gets a working copy with no import rewriting, in one folder they own. `@/lib/utils` (`cn`) and `@/components/ui/button` come from `shadcn init`; the Dialog is a Hiwar file (`ui/dialog.tsx`) because the Markdown item needs a version with Hiwar's reduced-motion rule.

**How items find each other:** shadcn follows a dependency only by full URL or by a registry namespace, so items name each other as `@hiwar/<item>`. A consumer adds one line to `components.json` and installs by name, and no domain is written into this repo:

```
"registries": { "@hiwar": "https://<demo-domain>/r/{name}.json" }

npx shadcn@latest add @hiwar/thread @hiwar/composer @hiwar/ai-sdk-adapter
```

The `theme` item adds Hiwar's colours (`--warning`, `--code`…) and the two `@source` lines Tailwind needs to see Streamdown's classes; every item that uses those tokens lists it. Without the `@source` lines Tailwind drops Streamdown's classes (the scratch app's built CSS was 13 KB smaller).

**Checks:** `scripts/registry.test.ts` (unit) keeps `registry.json` honest: every kit file is in exactly one item, every import a file makes is covered by its own item's dependencies, versions match `package.json`, and the theme matches `app/globals.css`. The CI job `registry` (`pnpm registry:check`) builds the registry, serves it, makes a fresh Next.js app with the newest `create-next-app`, runs `shadcn init`, installs `thread`, `composer` and `ai-sdk-adapter`, puts a page on them and builds the app.

**Deploy (T5.3):** the demo, the registry and Storybook are one Vercel project. `vercel.json` sets the build command `pnpm build:deploy`: `shadcn build` into `public/r`, `storybook build` into `public/storybook`, then `next build`, so Vercel serves `/` (→ `/ar`), `/r/<item>.json` and `/storybook`. Next drops the trailing slash and `/storybook` has no page of its own, so `next.config.ts` redirects it to `/storybook/index.html`. The CI job `deploy` builds this way and `pnpm deploy:check` starts the result and fetches each of them. Connecting the repo to Vercel is the owner's step; no domain is written into the repo.

**Supported consumers (D12):** React 19 + Tailwind v4 + shadcn (`components.json` present). React 18 and Tailwind v3 aren't supported. For P3, Learn2UX runs `shadcn init` first; for P4, Donatella Scout is a separate Next.js app. Fonts aren't shipped; components read `--font-sans` and `--font-mono`.
