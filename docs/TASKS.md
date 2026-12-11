# Hiwar milestones and tasks

Status: **approved 2026-11-30** (all decisions recorded) · Each task = one branch, one PR, one GitHub issue.

Size: **S** ≈ 1–2 h · **M** ≈ 3–4 h · **L** ≈ 5–7 h (including tests and review).

## Releases: why three instead of "v1 in 2 weekends"

The full plan is about **60–80 hours** with tests and docs. The roadmap gives Hiwar about 2 weekends. So ship in three releases, timed to when the roadmap needs each piece:

| Release | Milestones | Effort | Needed by | What you can show |
|---|---|---|---|---|
| **0.1 Walking skeleton** | M0 + M1 | ≈ 28 h | End of roadmap week 2 | Arabic and English replies stream end-to-end, Stop works, tests and CI green, deployed |
| **0.2 Content + agent UI** | M2 + M3 | ≈ 28 h | Week 5 (P3 needs citations) / week 6 (P4 needs approvals) | Code blocks, tables, citations, tool calls, approvals |
| **0.3 Complete + ship** | M4 + M5 | ≈ 22 h | Week 7 | Attachments, edit, mobile, a11y matrix, registry, README, video |

---

## M0 · Foundation

### T0.1 Project setup and CI · M · ✅ done 2026-11-30 (commit `0b7e924`, CI run #1 green)
- **Objective:** an empty but production-shaped repo, so every later task starts green.
- **Files:** `package.json` (pnpm, Node 22+), `next.config.ts`, `tsconfig.json` (strict), `app/layout.tsx`, `app/globals.css`, `components.json` (`rtl: true`), `eslint.config.mjs` (with the folder import rules from ARCHITECTURE §2), `vitest.config.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`, `.github/pull_request_template.md`, `README.md` (stub)
- **Depends on:** D4, D12, D13 (all approved). Per D12, `package.json` sets `react`/`react-dom` ^19 and `tailwindcss` ^4.
- **Acceptance:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm e2e` and `pnpm build` pass locally and in CI; an import from `ui/` into `ai` fails lint.
- **Tests:** one smoke unit test, one smoke Playwright test (page loads in `/ar` with `dir="rtl"`).

### T0.2 Spike: Streamdown with Arabic content · M · ✅ done 2026-11-30 (GO, see [spikes/streamdown.md](spikes/streamdown.md))
- **Objective:** prove the riskiest assumption before building on it (audit R2, R3, M7).
- **Files:** throwaway `app/spike/page.tsx`; findings in `docs/spikes/streamdown.md`
- **Depends on:** T0.1
- **Acceptance:** with screenshots, answer each question: per-block direction for 6 sample strings (incl. `React هي مكتبة…`), code stays LTR, unclosed fence and half table during streaming, custom code header without losing highlighting (override `pre` vs plugin options), `[n]` → component via a remark plugin, link-safety behaviour. Ends in **go / no-go**.
- **Tests:** none (spike). The spike page is deleted after.

### T0.3 Storybook · S · ✅ done 2026-11-30 (Storybook 10.6, `@storybook/nextjs-vite`; checked in all 4 combinations)
- **Objective:** a workbench with direction, locale and theme toggles.
- **Files:** `.storybook/main.ts`, `.storybook/preview.tsx` (decorator wraps `HiwarProvider` stub + `.dark`), one sample story
- **Depends on:** T0.1
- **Acceptance:** sample story renders in all 4 combinations; `storybook build` runs in CI.
- **Tests:** CI build step.

### T0.4 Tokens and fonts in CSS · S · ✅ done 2026-12-01 (token values, fonts and axe checked in 4 combinations)
- **Objective:** Figma tokens become CSS variables (DESIGN.md mapping).
- **Files:** `app/globals.css`, `app/fonts.ts` (`next/font`), `registry/hiwar/ui/tokens.stories.tsx`
- **Depends on:** T0.1, T0.3, D5, D6
- **Acceptance:** Tokens story matches Figma swatches in light and dark. The mono font stack has an Arabic fallback (`"IBM Plex Mono", "Noto Sans Arabic", monospace`) so Arabic comments in code aren't letter-spaced (spike A6).
- **Tests:** axe colour-contrast check on the Tokens story page (Playwright).

## M1 · Walking skeleton (vertical slice)

**Exit criteria:** pick the "Arabic basic" scenario in the deployed demo → the reply streams → press Stop → the message shows "Stopped" and Retry. CI is green.

### T1.1 Core types, direction, formatting · M · ✅ done 2026-12-01 (48 core tests + 14 parity tests with Streamdown)
- **Files:** `registry/hiwar/core/{types,direction,format,strings}.ts` + tests
- **Depends on:** T0.1
- **Acceptance:** types match ARCHITECTURE §4 (including the shared `HiwarChat` interface from §6); `detectDirection` uses the majority of strong characters and ignores code spans and URLs; `formatNumber('ar', 1234)` gives Latin digits by default and Arabic-Indic digits with `numberingSystem: 'arab'` (D7); `formatFileSize('ar', 10_000_000)` uses the localised unit, never a raw `MB`.
- **Tests:** table tests: ≥ 15 direction cases, Arabic plurals for 0, 1, 2, 3, 11, 100, both numbering systems, file sizes in `ar` and `en`.

### T1.2 Fixtures and replay route · M · ✅ done 2026-12-01 (25 tests; checked with curl against the production server)
- **Files:** `fixtures/types.ts`, `fixtures/{ar-basic,en-basic,ar-code}.ts`, `fixtures/fold.ts`, `app/api/chat/route.ts`
- **Depends on:** T1.1
- **Acceptance:** `POST /api/chat?scenario=ar-basic` returns a UI message stream, identical every time; unknown scenario → 400; a `delay` param for slow streams.
- **Tests:** unit for `fold` (chunks → final message); route handler test for 200 / 400.

### T1.3 AI SDK adapter · M · ✅ done 2026-12-03 (25 toHiwar + 9 hook tests against the real useChat; v7 names in ARCHITECTURE §4)
- **Files:** `registry/hiwar/adapters/ai-sdk/{to-hiwar.ts,use-hiwar-chat.ts}` + tests
- **Depends on:** T1.1, T1.2
- **Acceptance:** first, check `node_modules/ai/docs` and record the exact v7 names (tool states, approval API, edit, throttle) in ARCHITECTURE §4. `toHiwar` maps text, tool, source and file parts and drops the rest; `status` is `stopped` after `stop()`.
- **Tests:** unit for `toHiwar` on every fixture; status mapping table.

### T1.4 Markdown component · M · ✅ done 2026-12-10 (per-item direction while streaming, no static fallback; aligned table columns; no raw syntax mid-stream; 79 unit tests + 16 Storybook e2e, axe in 4 combinations)
- **Files:** `registry/hiwar/ui/markdown.tsx` + story + test
- **Depends on:** T0.2 (GO), T1.1
- **Acceptance** (spike conditions A1, A2, A4, A5 included):
  - A small rehype plugin sets `dir` on every `p`, `li`, `h1–h6` and `blockquote` with the same majority rule as `detectDirection`, **in streaming mode too**: the spike's mixed list gets per-item direction while streaming. If that can't be done cleanly, fall back to `mode="static"` once the message is complete, and say so in the PR.
  - Tables take one direction for the whole table; cells get no `dir` of their own. ~~Cells use `unicode-bidi: plaintext`~~: in Chromium that made each cell align to its own direction, so columns were ragged. Built instead: `rehype-dir` wraps cell text whose direction differs from the table's in an isolating `<span dir>` (ARCHITECTURE §5).
  - Code is LTR; Streamdown's defaults stay first in `remarkPlugins` (ours are appended).
  - `javascript:` links are blocked; `components.img` renders a placeholder that never requests the remote URL.
  - External links go through `linkSafety.renderModal` with our own Radix dialog (`role="dialog"`, focus trap, ar/en text); `onLinkCheck` allow-lists configured hosts.
  - Streamdown's UI strings come from `core/strings.ts` through `translations`.
  - Partial markdown doesn't flicker in the "mid-stream" story.
- **Tests:** Testing Library: `dir` per block for the fixtures, including the mixed list in streaming mode; table cells have no `dir`; image placeholder makes no request; sanitising cases; the link dialog has `role="dialog"` and both languages.

### T1.5 Thread and Message (text parts) · M · ✅ done 2026-12-10 (pinned to the newest text, "Jump to latest" after scrolling up; the live region says how a reply ended, with its first sentence; a Stop or error before the first words still shows; 58 new unit tests + 14 Storybook e2e, axe in 4 combinations)
- **Files:** `registry/hiwar/ui/{hiwar-provider,thread,message}.tsx` + stories + tests
- **Depends on:** T1.4
- **Acceptance:** user bubble on the end side, assistant as a document; stays pinned to the bottom unless the user scrolls up, then shows "Jump to latest"; stopped and error states render; one polite live region announces when a reply finishes.
- **Carried over from T1.3:** Stop before the first text shows no "Stopped" label, and a request that fails before any reply has no message to show its error on. Both must still show.
- **Tests:** Testing Library for states and live region text; scrolling is tested in T1.7 (Playwright). Also done now in Storybook e2e (`e2e/storybook/thread.spec.ts`), with a simulated stream.
- **Built:** the carried-over fix is in the adapter: `toHiwar` adds an empty reply (`<question id>-reply`) while the first chunk is awaited, after an early failure and after an early Stop, and `retry(id)` on it asks the question again (ARCHITECTURE §4). Messages are memoised by content (AUDIT M8); the live region takes the reply's first sentence from `core/first-sentence.ts` (AUDIT M11). Copy and Retry buttons stay in T2.4.

### T1.6 Composer, basic · M · ✅ done 2026-12-10 (grows to eight lines, then scrolls; takes the direction of the typed text; Enter sends, Shift+Enter adds a line, an IME never sends, Safari included; Send ↔ Stop, with a double-click guard and focus kept in the box; 31 new unit tests + 12 Storybook e2e, axe in 4 combinations)
- **Files:** `registry/hiwar/ui/composer.tsx` + story + test
- **Depends on:** T1.1
- **Acceptance:** auto-grow; direction follows the typed text; Enter sends, Shift+Enter is a new line, IME composition never sends; Send ↔ Stop while streaming; disabled when empty.
- **Tests:** Testing Library with `user-event` for keys, IME (`isComposing`) and states.
- **Built:** `Composer` takes `status`, `onSend(text)` and `onStop()`, and keeps its own text: it trims it for `onSend`, then empties itself. It grows with CSS `field-sizing: content` (measured after each change where that is unsupported) up to eight lines, 192 px. Enter doesn't send while `isComposing` is set, between `compositionstart` and `compositionend`, or with `keyCode` 229 (Safari ends the composition before that keydown). Stop appears under the pointer that clicked Send, so a Stop click within 400 ms of sending is ignored; without that, a double-click on Send stopped the reply it had just started. If Send or Stop has focus when it goes away, focus moves to the box. Storybook e2e (`e2e/storybook/composer.spec.ts`) checks what jsdom can't: height, where Stop appears, the double-click, focus when a reply ends on its own, axe.

### T1.7 Demo page and first e2e · S · ✅ done 2026-12-10 (9 e2e + 1 route test); Vercel preview pending
- **Files:** `app/[locale]/page.tsx`, `app/[locale]/layout.tsx`, `e2e/chat.spec.ts`
- **Depends on:** T1.2–T1.6
- **Acceptance:** `/ar` and `/en` work with a scenario picker; deployed preview on Vercel.
- **Carried over from T1.3:** the replay route reuses one message id for every reply; give each reply its own.
- **Tests:** Playwright: send → streams → complete; stop mid-stream → "Stopped"; scroll-up stops auto-scroll; axe has no violations in `/ar` and `/en`.
- **Built:** `page.tsx` (server) gives `ChatDemo` (`chat-demo.tsx`, client) each fixture's title, question and language; the replies stay on the server. The header follows the Figma screens: sparkle, title and subtitle at the start; at the end a scenario picker (a native `<select>`) and the language pill. Each scenario is its own conversation: picking one mounts a new conversation with its question ready in the composer, so `useHiwarChat` needed no new options. A reply still streaming in the old conversation stops, because `useChat` stops its chat when it unmounts (@ai-sdk/react 4). Replies stream at 80 ms a chunk, about 4 s each, slow enough to watch and to press Stop. The replay route now gives each reply its own id, `msg-<scenario>-<random>`: with one id per scenario, the reply after a stopped one also showed as stopped. `e2e/chat.spec.ts` runs against the production build: send → streams → complete, and Stop → "stopped" → the next reply completes, in both languages; scrolling up mid-reply stops the following; picking another scenario mid-reply aborts that request and starts over; the language link; axe before and after a reply in `/ar` and `/en`. Both scroll tests, here and in the Storybook thread spec, scroll up in 100 px wheel notches (`e2e/scroll.ts`): a single 400 px wheel event lost a race with the follow animation in about 1 run in 30. M1's exit criteria also ask for Retry on a stopped reply; that button comes with T2.4.
- **Vercel:** not connected yet. The repo owner imports the GitHub repo in Vercel, which installs Vercel's GitHub app on it; then Vercel deploys `main` and gives every PR a preview URL (WORKFLOW.md).

## M2 · Rich content

### T2.1 Code block chrome · M · ✅ done 2026-12-11 (6 unit + 6 Storybook e2e)
- Configure Streamdown's built-in code block, **fully LTR including the header** (D14): localised labels through `translations`, download turned off through `controls`, Hiwar icons through `icons`, line numbers on, highlighting loaded lazily. **Never override `pre` or `code`**: that drops highlighting (spike A3). **Tests:** Playwright clipboard check; Testing Library `dir="ltr"` inside an RTL message; highlighted tokens present. Depends on T1.4.
- **Built:** Streamdown's own code block, styled to the Figma CodeBlock from `markdown.tsx` with CSS only (DESIGN.md has the measurements). The copy button shows lucide's copy icon with a visible label (نسخ / Copy, then تم النسخ / Copied); its accessible name stays "نسخ الكود" / "Copy code", which contains the label. Highlighting is Shiki through `@streamdown/code`, in `code-highlighting.ts`. `markdown.tsx` imports it with `import()` the first time a reply has a code fence, open or closed, so Shiki is a chunk of its own. Until it loads, code shows plain; if loading fails, the next reply with code tries again. The Shiki theme is CSS variables, so light and dark follow the tokens: comments in text/secondary, the rest in text/code, as in the Figma. Line numbers are on, in text/secondary: Streamdown's half-strength default is about 2.2:1 on bg/code, under WCAG AA. Found on the way: the Arabic line height (`:lang(ar)`, 1.75, in `globals.css`) applies to every element, so code lines were 22.75 px on Arabic pages and 21 px on English ones; inside a code block, lines now keep the block's own 12/16 and 13/21. Unit tests: copy writes the code and announces "copied"; Hiwar's colours once Shiki loads; line numbers; lazy loading and the retry, with the module mocked; every element of the block is LTR inside an RTL message. Storybook e2e: the real clipboard in both languages; colours, line numbers and line heights in both languages and themes; axe in every story. Each new test was checked against a deliberate bug (11 mutations, all caught).

### T2.2 Bidi fixture suite and visual tests · M · ✅ done 2026-12-11 (9 new fixtures; 24 screenshots, Linux baselines gating CI; 40 new fixture tests)
- Add the remaining fixtures (ARCHITECTURE §7); Playwright screenshot per fixture × direction; per-platform snapshot paths; committed Linux baselines gate CI; `pnpm visual:baseline` / `pnpm visual` for local comparison; a manual workflow to update Linux baselines (D10, WORKFLOW.md "Visual tests"). **Tests:** the screenshots themselves. Depends on T1.7.
- **Built:** the nine remaining v1 fixtures; ARCHITECTURE §7 lists all twelve with their ids. The tool, approval, citation and error fixtures use the chunks a real AI SDK 7 stream sends (`tool-input-*`, `tool-output-available` and `-error`, `tool-approval-request`, `source-url`, `error`). `fixtures.test.ts` checks that every fixture follows the stream protocol and that `toHiwar` turns each into the parts it is there to test; the replay route's tests already loop over every fixture. The fixture gallery (`fixtures/fixtures.stories.tsx`, Storybook "Hiwar/Fixtures") shows each one finished, and `e2e/visual/fixtures.spec.ts` takes its screenshot in Arabic/RTL and English/LTR, after the fonts and, for code, Shiki's colours. They run as Playwright project `visual`: not in `pnpm e2e`, but in `pnpm visual:baseline` / `pnpm visual` locally and in the new CI job `visual`, which compares with the committed Linux baselines and fails on a missing one. "Update visual baselines" (`.github/workflows/update-visual-baselines.yml`) writes them. It starts when a PR gets the label `update-visual-baselines`, which works before the workflow is on `main` (T2.2's own baselines came that way), or from Run workflow on any other branch. Its build job can only read; the job that pushes runs no code from the branch and commits only PNGs. CI gained a `workflow_dispatch` trigger so that workflow can start CI on its commit.
- **Found in T2.2:** the screenshots show two places where the majority-of-letters rule (ARCHITECTURE §5) reads wrong in Arabic. The question "ما الفرق بين useEffect و useLayoutEffect؟" and the table cell "useEffect بالتفصيل" come out LTR, because their English identifiers have more letters than the Arabic around them. Left as is for now; the baselines record it.
- **Found on the way:** T2.1's lazy-highlighting tests let `waitFor` wait 15 s for Shiki, but the tests kept Vitest's 5 s timeout, so a cold load could fail them (it did once in three full runs). One constant, `LOAD_MS` in `code-highlighting.test.tsx`, now sets every wait on the real load, and each test allows 5 s more.

### T2.3 Citations · L · ✅ done 2026-12-11 (87 new unit tests, 17 new e2e; D16 proposed)
- Source parts → remark plugin (start from the spike's version in [spikes/streamdown.md](spikes/streamdown.md), appendix) turns `[n]` into `CitationMarker` (only when source `n` exists, never in code) → `CitationPreview` popover on hover and focus, Escape to close; source list under the message. **Tests:** unit for the plugin (including `[1]` in code and a missing source); Testing Library for keyboard open/close; e2e on the citations fixture. Heads-up from T1.4: while streaming, a `[n` or `[n]` at the very end shows as a link in progress (remend + `hold-back.ts`) until the next character arrives. Depends on T1.4, T1.3.
- **Built:** `rehype-citations.ts` turns each `[n]` in prose (1–99, Latin or Arabic-Indic digits; never in code or link text) into a `<hiwar-citation>` element. `Markdown` takes the message's `sources` and renders that element as a `CitationMarker` when source n exists, or as the text it was otherwise. It looks the source up when rendering, through context, so a marker appears as soon as its source arrives, even after the text that cites it. `citation.tsx` holds the three Figma components; DESIGN.md has their measurements and behaviour. `CitationMarker` is a button that opens a Radix popover:
  - The preview opens 150 ms after the pointer comes to rest on the marker, at once on focus, and on a press. A press also moves focus to the preview's link.
  - It closes 200 ms after the pointer leaves both the marker and the preview, when focus leaves both, on Escape, and on a press outside.
  - The preview is portalled, so Tab from its link goes on to whatever follows the marker.

  `CitationPreview` shows the title, the passage and the source's address next to "Open source". `SourceList` is the sources chip under the reply and the list it opens. `Message` gives its source parts to each text part and shows the list last. `hold-back.ts` now keeps a finished `[n]` at the end of a streaming reply, so its marker shows at once, and holds back `[` and `[n` until the `]` arrives. In exchange, a link written as `[1](url)` shows as a citation until its `(` arrives. That settles the T1.4 heads-up: a test streams `ar-citations` one character at a time and never sees a bracket. `HiwarProvider` also passes `numberingSystem` down now, for the marker's number.
- **Differs from the plan:** the `[n]` plugin runs in rehype, after sanitize, like `rehype-dir.ts`, not in remark as in the spike. An element made in remark has to pass Streamdown's sanitize through `allowedTags`, but Streamdown 2.8 applies `allowedTags` only with its default rehype plugins, and Hiwar adds `rehypeDir`. Any `allowedTags` also turns off Streamdown's incremental repair of streaming markdown. After sanitize neither applies, and a `<hiwar-citation>` the model writes as raw HTML is still removed (tested). Source links open without the link dialog, since their address shows next to them: proposed as D16.
- **Tests:**
  - Unit: the plugin on hast trees; the components with Testing Library (keyboard open and close, focus, Tab order, the hover delays, touch, a press outside, what Escape and a press outside do to focus, the preview's content and links, the source list); Markdown and Message with sources; hold-back.
  - e2e: `e2e/citations.spec.ts` runs the citations fixture in `/ar` and `/en` through the replay route, with axe while a preview is open. `e2e/storybook/citation.spec.ts` checks where the preview sits (8 px under the marker, start edges lined up), moving the pointer onto it, Escape, Tab order and touch, plus axe in both directions and themes.
  - Visual: the `ar-citations` screenshots change (markers and the chip), so the PR needs the label `update-visual-baselines`.
  - Each new test was checked against deliberate bugs: 29 mutations, all caught. The first run missed one; see below.
- **Found on the way:**
  - jsdom has no layout, so floating-ui saw the marker clipped by a 0×0 viewport, and `hideWhenDetached` hid every preview. The unit tests now give the viewport and the markers a size.
  - The hover tests passed alone but failed once while a build ran beside them: user-event awaits between steps, and on a busy machine the 150 ms delay can pass inside one. They now use `fireEvent`, which dispatches at once, and one test pins both delays with fake timers.
  - The first mutation run let one bug through: a dismissal that kept the old focus, so the preview stayed open after a later hover ended. The test meant to catch it pressed outside with user-event, and that press moves focus first, so a blur cleared it anyway. Radix 1.3 closes the popover on the click that ends a primary-button press outside, not on pointerdown. Focus is still inside the preview then only if the press didn't move it (a target whose mousedown is prevented). Escape also keeps focus, on the marker. Two tests now take those paths, and each one fails with the bug.
  - T2.1's lazy-highlighting test failed again, in one of three unit runs, and this time not for lack of time (T2.2 gave it 15 s). Shiki stops colouring a line once it has spent 500 ms on it, and the first line it colours also compiles the grammar: 195 ms on an idle machine here, more on a busy one. Hiwar passes its theme as both light and dark, so Shiki colours each line twice. When the first pass ran out of time, the comment came back in the code colour, and nothing colours a line again. Fixes:
    - The loading tests now wait for Hiwar's colours on any token. Those arrive even when Shiki stops early.
    - A new test checks which token gets which colour, through Hiwar's plugin, with Shiki's clock stopped for that line.
    - A harness that cuts Shiki's first pass short makes the old test fail every time; the new tests pass under it.
  - The app can still be hit by the same limit: on a slow device, a comment on the first highlighted line can stay in the code colour. Streamdown's code plugin doesn't let Hiwar raise Shiki's limit. Owning the plugin would allow it, and would colour each line once instead of twice. Separately, the visual test's wait for highlighted code (`span[style*="--sdm-c"]`) also matches Streamdown's plain placeholder (`--sdm-c: inherit`), so it doesn't wait for Shiki. Its screenshots have passed regardless.
- **Fixed after the merge:** CI run #43 on `main` failed three of the Storybook hover tests, all in English: the preview never appeared.
  - Storybook loads the fonts from Google Fonts with `display: swap` and no fallback of matching size (the app's `next/font` has one). Text first lays out in a system font and moves when IBM Plex Sans arrives.
  - A marker that moves from under a resting pointer gets `pointerleave`. Its preview closes, or never opens when the font lands inside the 150 ms delay. The component is right to close it: the tests hovered before the text had settled.
  - `openStory` in `e2e/storybook/citation.spec.ts` now lays the page out and waits for `document.fonts.ready` first.
  - To check it, a harness swapped in a fallback as wide as Linux's DejaVu Sans, which moves the first English marker 56 px, and held the font until just after the hover. Under it, the old tests failed 3 of 6, two of them as on CI; the new ones passed 6 of 6.

### T2.4 Message actions · M · ✅ done 2026-12-11 (47 new unit tests, 3 new e2e; failed replies stay marked)
- Copy (plain text), Retry (regenerate), with localised labels; Retry after stop and after error. **Tests:** Testing Library callbacks; e2e retry after a failed fixture. Depends on T1.5, where `retry(messageId)` already works on a reply stopped or failed before its first words.
- **Found in T1.5:** an error shows only while it is the chat's latest state (as built in T1.3). After the next question, a reply that failed mid-way looks complete, and one that failed before its first words disappears. Keep failed replies marked, as stopped ones are (`onFinish` also gives `isError`), before adding Retry to them. **Done in T2.4**, first.
- **Built:**
  - **Failed replies stay failed.** `useHiwarChat` records a failure from `onFinish({ isError })`, with the error `onError` gave just before, the same two ways it records a stop: by the reply's id, or by the question's when the reply failed before its first chunk. Retry and edit forget both. `toHiwar` takes them as `failed` and `failedBeforeStart` (ARCHITECTURE §4, approved in the plan review).
  - **`MessageActions`** (`message-actions.tsx`) is the Figma's row under a reply, at its start side: Copy, Retry, then the sources chip. T2.3's chip moved into it, so `citation.tsx` now has `SourcesButton` (the chip) and `SourceList` (only the list, which the row shows under itself).
  - **Copy** shows under any reply with text once it stops streaming, stopped and failed replies too. It puts `copyText(parts, strings)` on the clipboard, a new core function: the markdown as written, then the sources as numbered links under "مصدران:" / "2 sources:". The links come from `safeHref`, which moved to core for this. A check and "Copied" (in the row's own live region) show for 2 s. A clipboard that refuses changes nothing, as in the link dialog: the reply is still on screen to select.
  - **Retry**: `Thread` takes `onRetry` and passes it to the last message only. A reply shows the button once it has ended; a question shows none. The function it passes never changes: it calls the latest `onRetry` (adapters make a new one with every update), so no other message re-renders (AUDIT M8). It moves focus to the conversation first, since the button goes away with the reply.
  - **Demo:** the page passes `chat.retry`. The replay route now reads the body's `trigger`: a retry replays the fixture's new `retry` when it has one. Only `ar-error` has one, the whole reply, so its question fails and its Retry succeeds.
- **Differs from the plan:** "Copy (plain text)" became the markdown as written, with the sources at the end, as chosen in the plan review: code blocks, tables and links stay whole in apps that read markdown.
- **Tests:**
  - Unit: the adapter keeps failed replies, with their errors, through the next question, a retry with a reused id, and a retry that brings no reply; `toHiwar` for both kinds and the current request's precedence; `copyText`; `MessageActions` (which reply gets which button, the order, Retry, the chip, Copy's text, check, timing, and a refusing or missing clipboard); Thread (Retry under the last reply only, focus after it, the latest `onRetry`); the route's retry; the retry fixture.
  - e2e in the demo: a failed reply stays failed after the next question, and Retry under the latest one gets the whole reply with focus kept in the conversation; Stop, then Retry; Copy read back from the real clipboard. The Thread and Message stories now pass `onRetry`, so the Storybook axe checks cover both buttons.
  - Visual: Copy now shows under every finished fixture reply, so every screenshot changes and the PR needs the label `update-visual-baselines`.
  - Mutations: 41 deliberate bugs, all caught. The first run let one through: a retry that kept the mark of a reply that failed before its first chunk. The stale mark shows only when the retried request brings no reply at all; a test now covers that.
- **Found on the way:** in one of three unit runs, a T1.3 test in `use-hiwar-chat.test.ts` failed: its wait for a whole fixture to stream gave up at Testing Library's default 1 s. That stream takes 0.5–0.9 s on `main` too (a render per chunk), so the hook was no slower; the wait was too short for a busy machine. The file's waits now get 3 s, still under the 5 s test limit. With the stream slowed on purpose, the test fails at the old limit and passes at the new one.
- **Follow-up (T3.2):** a reply that was stopped or failed and is then continued by an approval keeps its old mark, since only retry and edit forget marks. Forget them when the continuation starts.

## M3 · Agent UI

### T3.1 ToolCallCard · M · ✅ done 2026-12-11 (62 new unit tests, 26 new e2e; five choices from the plan review)
- All `ToolState`s from ARCHITECTURE §4; collapsible; LTR input and output; retry on error. **Tests:** Testing Library per state; story per state × direction. Depends on T1.3.
- **Built:**
  - **`ToolCallCard`** (`tool-call-card.tsx`) is the Figma's card for one tool call: a header button (a wrench, the tool's name in IBM Plex Mono, a chip for how the call is going, a chevron) over a body with the input, the result or the error. It draws four states: `input-streaming` and `running` (a spinning loader; the body adds "Waiting for result…"), `done` (a check) and `error` (an alert triangle). `awaiting-approval` and `denied` draw nothing: the ApprovalCard (T3.2) is theirs. A call with nothing to show has no body, and so no chevron. The root has `data-hiwar="tool-call"` and `data-state`; the header has `aria-expanded` and `aria-controls`.
  - **Open and closed:** a call that streams, runs or has failed starts open, a finished one closed. A call that finishes while on screen closes itself, unless the person already opened or closed it. `defaultOpen` fixes where it starts, for good.
  - **Input and result** are code: an LTR box in every direction, wrapped inside the card and never scrolled. `formatToolValue` (core, `tool-value.ts`) gives a string as it is and anything else as JSON indented by two spaces, Arabic unescaped; it never throws, even for a cycle. The AI SDK gives `input` as `undefined` at `tool-input-start` and as a partly parsed value on every delta, so the card shows whatever has arrived.
  - **A failed call** shows the tool's own `errorText` in a danger box, as the server sent it (no box when there is no text) and, when the card is given `onRetry`, an outline Retry button. The AI SDK cannot retry one call, so Retry asks for the whole reply again, as the Retry under the reply does.
  - **`Message`** draws a card for each tool part, among the text in the order they came, and gives it `onRetry` (with the reply's id) once the reply has ended; Thread passes `onRetry` to the latest reply only, so that is where a failed card shows Retry. `Message` no longer says "Writing a reply…" beside a call that is streaming or running; the card's chip says so.
  - **Stories** (`tool-call-card.stories.tsx`): each state, long values, a long name, a long error, and the two fixture replies, so the Storybook axe checks cover them.
- **Differs from the plan:** the plan said "all `ToolState`s". Five choices were taken as proposed in the plan review ("go with first choice"): (1) the card draws four states, and `awaiting-approval` and `denied` wait for T3.2; (2) the open and closed rules above; (3) Retry on a failed call regenerates the whole reply, shows only on the latest reply once it has ended, and only when the card is given `onRetry`; (4) input and result are LTR code boxes, a string as it is and anything else as indented JSON, where the Figma has one line of input and a line of prose for the result; (5) the error box shows the tool's own text, raw. Two more were mine, beyond those five: the "Writing a reply…" change in `Message`, and the sentence in ARCHITECTURE §7 that said `Message` would draw tool calls "until T2.3, T3.1 and T3.2", which now says what `Message` draws.
- **Tests:**
  - Unit (62 new): `formatToolValue` (14: strings as they are, scalars, indented JSON, Arabic left readable, input that has half arrived, and `undefined`, a function, a symbol, a BigInt and a cycle without throwing); the card (35: each state, the open and close rules, including a call that changes state on screen, LTR code in an Arabic UI, Retry); `Message` (11: the card among the text in order, every call in its own state, a re-render through the memo, no card for `awaiting-approval` or `denied`, "Writing a reply…" not beside a running call, Retry on the card); Thread (2: Retry on the latest reply's card alone, and it keeps focus in the conversation when the card goes away).
  - Storybook e2e (`e2e/storybook/tool-call-card.spec.ts`, 24): the Figma's sizes for the header, the chip and the body in both directions (these tests use `expect.soft`, so one run names every part that is off); LTR code on an RTL page; the keyboard path, the focus ring, the pointer and the hover; the chevron and the spinner, with and without reduced motion; long values and a long error at a phone's width; the chips' colours in both themes; axe.
  - App e2e (`e2e/tools.spec.ts`, 2): `ar-tool` draws its card between the two texts, finished and closed, and the keyboard opens it; `en-tool-error` ends on a failed, open card with its error, and the card's Retry asks for the whole reply again with focus kept in the conversation.
  - Visual: `ar-tool` and `en-tool-error` now draw their cards, so the PR needs the label `update-visual-baselines`. `ar-approval` is unchanged: it draws no card until T3.2.
  - Mutations: 102 deliberate bugs, 39 in the unit tests, 61 in the Storybook build (rebuilt in eight batches) and 2 in the app build. 101 were caught, each by a test meant for it. The one that was not, taking `font-mono` off the code box, changes nothing: `--font-mono` is already the family a `pre` gets from Preflight. The runs found gaps and led to tests: a `Message` re-rendered through its memo; a result shown only once the call is done; and the card's clipping, the chip's text and icon, the chevron's turn, the spinner and reduced motion, the header's pointer, hover and outline, the body's vertical padding, Retry's padding and how a long error wraps. With several bugs in one build, a test that stops at its first failing assertion hides the rest, so the tests that measure use `expect.soft`.
- **Found on the way:**
  - The local Windows baselines in `e2e/__screenshots__/win32` date from T2.2 and T2.3, before T2.4 added the Copy row, so `pnpm visual` fails on all 24 fixtures on this machine, by 48 px of height on fixtures with no tool call. Nothing from T3.1 caused it. `pnpm visual:baseline` refreshes them; the Linux baselines CI uses change only through the label.
  - axe-core 4.14.1's colour-contrast rule skips text made only of Arabic letters: the same 1.16:1 colours are flagged on "Done" and not on "اكتمل". So the Arabic runs of the axe checks say nothing about contrast. For this card the chips' colours are pinned by value in both languages and themes, and the English runs check the same token pairs. Any story with Arabic-only text has the same blind spot; a contrast check by token pair, in a unit test, would close it for good.
- **Follow-ups:** a height cap for a very long result (it shows whole, in a box that grows); custom cards per tool name; the AI SDK's tool `title` in place of the tool's name.

### T3.2 ApprovalCard and approval flow · L
- Card (pending / approved / rejected with reason); `approve` / `reject` in `useHiwarChat` via the AI SDK approval API with auto-continue; the replay route serves a continuation fixture after an approval. **Tests:** unit for the mapping; e2e approve path and reject path in both locales; focus moves to the result after a decision. Depends on T3.1.
- **From T2.4:** a reply that was stopped or failed and is then continued by an approval keeps its old mark, since only retry and edit forget marks. Forget them when the continuation starts.
- **From T3.1:** `ToolCallCard` draws nothing for `awaiting-approval` and `denied` (`hasCard`), so `Message` shows the approval fixture's text alone and the `ar-approval` screenshot has not changed. Draw the ApprovalCard for those two states where `Message` draws the card, and expect that screenshot to change.

## M4 · Composer complete

### T4.1 Edit and resend · M
- Edit a user message → messages after it are dropped → resend. **Tests:** e2e; adapter unit. Depends on T1.6, T2.4.

### T4.2 Attachments · L
- Picker, paste, drag-and-drop; type and size validation (4 MB in the demo); image previews (object URLs revoked); chips with remove. **Tests:** Testing Library validation; Playwright file chooser and drop. Depends on T1.6.

### T4.3 Mobile layout · M
- Sticky composer, safe areas, 375 px Playwright project. **Tests:** e2e on the mobile project. Depends on T1.7.
- **From T1.7:** at 320 px the header's scenario picker shortens its title (`English · pr…`).
- **Carried over from T1.6:** on a touch keyboard Enter sends (`enterKeyHint` labels the key Send) and there is no Shift+Enter, so a message can't have a second line. Decide whether Enter adds a line on touch screens and only the Send button sends, and test it on the mobile project.

## M5 · Quality and ship

### T5.1 Accessibility pass · M
- Full keyboard path; visible focus; icon-button labels in both languages; focus after send / stop / approve (send and stop: done in T1.6); reduced motion; the external-link dialog from T1.4 is announced as a dialog and traps focus; axe in 4 combinations fails CI. Carried over from T1.4: a blocked link (`javascript:`) shows Streamdown's English "[blocked]" and a "Blocked URL: undefined" tooltip; localise both. **Tests:** axe matrix spec; keyboard-only e2e. Depends on M3.

### T5.2 Registry · M
- `registry.json`, `shadcn build`; a CI job installs 3 items into a fresh scratch Next.js app and builds it. **Tests:** that CI job. Depends on M3.

### T5.3 Ship · M
- Deploy demo and Storybook; README (problem, how Hiwar differs from AI Elements and assistant-ui, architecture diagram, install, screenshots in both languages, numbers: test count, axe 0); 60-second video. **Tests:** link check in CI. Depends on T5.1, T5.2.
- **From T1.7:** the demo page is light only, while the Figma's English screen is dark. Add the dark theme (`.dark` on `<html>`, from the OS setting or a switch).

---

## Next task

**M0 is complete** (T0.1–T0.4); **T1.1–T1.7** are done, except T1.7's Vercel preview, which needs the repo connected to Vercel. **M2 is complete** (T2.1–T2.4). With Retry from T2.4, M1's exit criteria are met but for that preview. D16, from T2.3, waits for review. **T3.1** (ToolCallCard) is done. Next is **T3.2: ApprovalCard and approval flow**.
