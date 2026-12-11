# Technical audit of `IMPLEMENTATION_PLAN.md`

Status: planning · Date: 2026-11-30 · Versions checked against npm on this date.

## 1. Verdict

The direction is right: own message types, deterministic fixtures, direction per block, code always LTR, registry distribution. Four things need to change before any code is written:

1. **The schedule is not realistic.** The plan's v1 scope is about 60–80 hours of work with tests and docs, not "2 weekends" (≈ 20–24 h). Ship in three releases timed to the roadmap, starting with a vertical slice (see `TASKS.md`).
2. **Don't build the bidi or streaming-markdown engine yourself.** Streamdown already does per-block direction (majority of strong characters, code always LTR) and repairs unfinished markdown. Hiwar's value is the components, states, Arabic polish and tests around it.
3. **The generic SSE adapter is probably unnecessary.** NestJS can speak the AI SDK's own UI message stream protocol, so P3 can use `useChat` directly. Keep the slot in the architecture but don't build it in v1.
4. **"Renders correctly in both directions" can't be checked by unit tests or axe.** It needs Playwright screenshot tests, and those need a fixed rendering environment (CI on Linux).

## 2. What holds up

| Plan decision | Verdict | Note |
|---|---|---|
| Own `HiwarMessage` types + AI SDK adapter | ✅ Keep | AI SDK message shapes have changed between majors (v4 → v5 was a rewrite). Owning a small type insulates every component. |
| Fixtures, never a live LLM in CI | ✅ Keep | Also gives you a demo "scenario" mode for free. |
| Code always `dir="ltr"` | ✅ Keep | Streamdown does this by default. |
| shadcn-style registry, no npm package | ✅ Keep, with a prerequisite | Consumer apps must already use Tailwind v4 + shadcn (see risk R6). |
| Playwright + axe in CI | ✅ Keep, add visual tests | axe finds missing labels and contrast issues, not reordered text. |
| Out of scope: voice, history, auth, npm | ✅ Keep | |

## 3. Missing requirements

| # | Missing | Why it matters | Proposed answer |
|---|---|---|---|
| M1 | **Message status** (`streaming`, `complete`, `stopped`, `error`) | The UI must look different for a reply that was stopped halfway vs one that failed | Add `status` and `error` to `HiwarMessage` |
| M2 | **What a stopped message looks like** | After Stop, the partial text stays; users need to see it was cut off | A "Stopped" note + Retry under the message |
| M3 | **UI locale vs content direction** | The plan puts `dir` on `<html>` from inside the kit. A library must not own `<html>`. | App sets `<html lang dir>`; `HiwarProvider` takes `locale` and `dir` and sets them on its own root |
| M4 | **Arabic plurals** | Arabic has 6 plural forms ("3 مصادر" vs "11 مصدرًا") | Use `Intl.PluralRules` in the strings table |
| M5 | **Digit policy** | `ar-EG` formats numbers with Arabic-Indic digits by default; Gulf apps often use Latin digits | Default `ar-u-nu-latn` (Latin digits), configurable |
| M6 | **Untrusted model output** | Markdown from a model is untrusted HTML: `javascript:` links, tracking images, raw HTML | Streamdown sanitises by default (rehype-sanitize + rehype-harden). Restrict link protocols, block remote images in v1. Its link-confirmation modal is on by default, so decide whether citation links skip it. **T2.3:** they skip it, since the source's address shows next to the link (D16, proposed). |
| M7 | **Citation format** | `[1]` markers in the text must map to source parts, but `[1]` inside code must not | A small remark plugin turns `[n]` in text nodes into `CitationMarker` only when source `n` exists. **Built in T2.3** as a rehype plugin that runs after sanitize (`rehype-citations.ts`; TASKS T2.3 says why). |
| M8 | **Re-render cost while streaming** | Re-rendering the whole thread on every token gets slow | Streamdown memoises per block; throttle `useChat` updates; memoise `Message` by id + status |
| M9 | **Where attachments go** | The kit shows files; uploading is the app's job. Vercel function bodies are limited to 4.5 MB. | Kit: validate type and size, preview, emit `File[]`. Demo: 4 MB limit, fixtures only. |
| M10 | **Mobile layout** | Most Gulf users are on phones: virtual keyboard, sticky composer, safe areas | Add a 375 px Playwright project and a sticky composer task |
| M11 | **Screen reader strategy** | Announcing every token floods the screen reader | One polite live region that announces "reply finished" + the first sentence; never live-region the streaming node |
| M12 | **Radix direction** | Menus and tooltips need `DirectionProvider`, or arrow keys move the wrong way in RTL | `HiwarProvider` wraps Radix's `DirectionProvider` |
| M14 | **Numbers + Latin units inside Arabic text** (found in the Figma review) | `الحد 10 MB` renders as `MB 10`: a number after Arabic letters becomes an Arabic number in the bidi algorithm | Format units with `Intl.NumberFormat` unit style or isolate them in `<bdi>`; tested in T1.1 |
| M13 | **Theming contract for consumers** | Registry code is copied into another shadcn app, which already has its own colour tokens | Use shadcn's CSS variables; add only `--warning`, `--success`, `--code` (see `DESIGN.md`) |

## 4. Risks and wrong assumptions

| # | Risk / assumption | Likelihood · impact | Mitigation |
|---|---|---|---|
| R1 | "2 weekends for v1" | High · High | Release 0.1 = M0 + M1 (≈ 28 h); 0.2 and 0.3 follow before roadmap weeks 5–7 (`TASKS.md`) |
| R2 | Plain HTML `dir="auto"` gives the right direction | High · Medium | It uses the **first** strong character: `React هي مكتبة…` becomes LTR. The Figma file shows this bug on a composer hint. Use Streamdown's majority-based `dir="auto"` for markdown, and the same rule (`detectDirection`) for the composer. |
| R3 | Customising the code block | Medium · Medium | Overriding `components.code` in Streamdown replaces the whole highlighting pipeline. Customise through `@streamdown/code` options or override `pre`. **Spike T0.2 confirms this first.** |
| R4 | Syntax highlighting weight | Medium · Low | Shiki is large. Load `@streamdown/code` lazily; v1 can ship with highlighting for 4–5 languages. |
| R5 | AI SDK details I couldn't fully verify from docs | Medium · Medium | Check against `node_modules/ai/docs` in T1.3: tool part state names (incl. denied), `sendMessage` with `messageId` for edit, `readUIMessageStream`, update throttling |
| R6 | Registry install in P3/P4 apps | Medium · High | Only works if Learn2UX and Donatella frontends use Tailwind v4 + shadcn. **Needs your answer (D12).** |
| R7 | Storybook 10 + Next.js 16 + Tailwind 4 | Low · Medium | Use `@storybook/nextjs-vite`; verify in T0.1 before writing stories |
| R8 | Screenshot tests differ across OSes (fonts, Arabic shaping) | High · Medium | Run visual tests only in CI (Linux); store baselines from CI |
| R9 | jsdom has no layout | Certain · Low | Scrolling, sticky composer and bidi checks go in Playwright, not Vitest |
| R10 | Live LLM mode on a public demo | Medium · Medium | Costs money and can be abused. Not in v1; add later behind a rate limit. |
| R11 | Cancelling a stream doesn't stop the model | Medium · Medium (P3) | `stop()` aborts the fetch; the NestJS handler must pass the request's abort signal to the model call |
| R12 | Overlap with Vercel AI Elements and assistant-ui | Certain · Low | Both exist and assistant-ui documents RTL. Hiwar's README must say what it does differently: Arabic-first polish, backend-agnostic props, published fixtures and tests. It's a portfolio project, so the differentiator is the quality you can prove. |

## 5. Stack compatibility (npm, 2026-11-30)

| Package | Version | Fit | Note |
|---|---|---|---|
| `next` | 16.4.x | ✅ | App Router. Read the bundled docs in `node_modules/next/dist/docs/` before writing code. |
| `react` | 19.3.x | ✅ | |
| `ai` / `@ai-sdk/react` | 7.0.x / 4.0.x | ✅ | Needs Node ≥ 22 and ESM. Only the adapter imports it. |
| `streamdown` (+ `@streamdown/code`) | 2.8.x | ✅ **new** | Per-block `dir`, code LTR, `remend` for incomplete markdown, per-block memo, sanitising |
| `use-stick-to-bottom` | 1.1.x | ✅ **new** | Hard to hand-roll correctly (user scrolls up, content grows) |
| `tailwindcss` | 4.3.x | ✅ | Logical utilities (`ms-*`, `pe-*`, `start-*`, `text-start`, `rtl:`) |
| `shadcn` CLI | 4.23.x | ✅ | `rtl: true` in `components.json`; `shadcn build` for the registry |
| `radix-ui` | 1.8.x | ✅ | `DirectionProvider` |
| `storybook` + `@storybook/nextjs-vite` | 10.6.x | ⚠️ verify | ESM-only; check Next 16 support in T0.1 |
| `@storybook/addon-a11y` | 10.6.x | ✅ | Manual checks while building |
| `vitest` + `@testing-library/react` | 5.1.x / 16.3.x | ✅ | jsdom for logic and behaviour only |
| `@playwright/test` + `@axe-core/playwright` | 1.65.x / 4.14.x | ✅ | e2e, axe and screenshots |

**Version findings while doing T0.1 (2026-11-30):**

| Choice | Why |
|---|---|
| **TypeScript 6.0.3**, not 7.0 | `typescript-eslint` (used by `eslint-config-next`) supports TypeScript `<6.1.0` only |
| **ESLint 9.39**, not 10 | `eslint-plugin-react`, `-import` and `-jsx-a11y` (all pulled in by `eslint-config-next` 16.4) declare ESLint ≤ 9. pnpm marks ESLint 9 deprecated; upgrade when `eslint-config-next` moves. |
| **No `vite-tsconfig-paths`** | Vite 8 (used by Vitest 5) has `resolve.tsconfigPaths`; the plugin's `tsconfck` wanted TypeScript 5 and is deprecated |
| **`cn` package instead of `clsx` + `tailwind-merge`** | `shadcn init` (4.23) now generates `export { cn } from "cn"`. The package is published by shadcn (`github.com/shadcn-ui/cn`), with no install scripts and no dependencies. |
| **Node 26** (`.node-version`) | Your fnm default; Vitest 5 and jsdom 31 need Node ≥ 22.12, and Vercel defaults to 26 |
| **shadcn base `radix`, style `radix-nova`** | Radix gives `DirectionProvider` (M12); the colour theme is replaced in T0.4 |
| **`vite` as a direct dev dependency** (T0.3) | `@storybook/nextjs-vite` declares Vite as a peer; with pnpm's strict layout it must be listed by us, pinned to the same 8.4.0 Vitest uses |
| **esbuild install script denied** (T0.3, `pnpm-workspace.yaml`) | pnpm 12 blocks unapproved install scripts. esbuild's only verifies/downloads its binary, which pnpm already installs as `@esbuild/<os>-<arch>`; esbuild runs fine without it |
| **Fixed a `shadcn init` bug** (T0.4) | It generated `--font-sans: var(--font-sans)`, which refers to itself, so the font was invalid and text fell back to the browser's serif. Now built from the `next/font` variables. |
| **IBM Plex Sans Arabic is available through `next/font`** (T0.4) | Only Figma lacked it. D6 keeps Noto Sans Arabic so code matches the design; switching later is a one-line change in `app/fonts.ts`. |
| **`ai@7.0.185`, not 7.0.186** (T1.2) | pnpm 12's default minimum release age refuses packages published in the last day. Asking for the brand-new 7.0.186 made pnpm write `minimumReleaseAgeExclude` entries for it and `@ai-sdk/gateway`, silently switching the protection off. Removed them and pinned the newest version old enough. Rule in `pnpm-workspace.yaml`: never add exclusions to get a new version. |
| **`tsconfck` deprecation + TypeScript 5 peer warning are back** (T0.3) | Pulled in by `vite-plugin-storybook-nextjs` → `vite-tsconfig-paths`, not by us; harmless, nothing to fix on our side |

**Dropped from the plan:** nothing. **Not added on purpose:** monorepo tooling, Docker, a state library, an i18n library (two locales and ~40 strings don't need one), Chromatic.

## 6. Sources

- AI SDK tool approvals: https://ai-sdk.dev/docs/agents/tool-approvals
- AI SDK with NestJS: https://ai-sdk.dev/cookbook/api-servers/nest · `pipeUIMessageStreamToResponse`: https://ai-sdk.dev/docs/reference/ai-sdk-ui/pipe-ui-message-stream-to-response
- Streamdown direction, memoisation and link safety: https://streamdown.ai/docs/configuration · https://streamdown.ai/docs/memoization · https://streamdown.ai/docs/link-safety · https://vercel.com/changelog/streamdown-2-4
- shadcn RTL: https://ui.shadcn.com/docs/rtl
- AI Elements (overlap): https://elements.ai-sdk.dev/components/confirmation · assistant-ui RTL: https://www.assistant-ui.com/docs/rtl
