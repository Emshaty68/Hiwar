# Decisions

All 13 decisions are recorded (2026-11-30). Implementation can start with T0.1 once you give the go-ahead.

## D12 investigation (reference)

### D12 · Registry prerequisite in the Learn2UX and Donatella frontends — ✅ approved 2026-11-30

**Question:** do the Learn2UX and Donatella frontends use Tailwind v4 and shadcn, so `npx shadcn add <hiwar-url>` works there?

**Status:** investigated and approved 2026-11-30 · the recommendation below is the decision

#### Facts (read-only, from the public GitHub repos, `main` branch)

| | **Learn2UX** (P3) | **Donatella** (P4) |
|---|---|---|
| Repo | github.com/Mohamedkhaled68/Learn2UX | github.com/Mohamedkhaled68/Donatella |
| Framework | Next.js `^16.2.5`, App Router (`app/[lang]/`) | Vite `^5.4.8` SPA, react-router-dom 6 |
| React · language | `19.2.4` · TypeScript (strict) | `^18.3.1` · JavaScript (`.jsx`) |
| Tailwind | `^4` with `@tailwindcss/postcss`, CSS-first (`@import "tailwindcss"`, `@theme`) | `^3.4.14`, v3-style (`tailwind.config.js`, `@tailwind base`) |
| shadcn | ❌ no `components.json`, no Radix / cva / tailwind-merge / clsx | ❌ same; uses lucide-react, react-icons |
| Colour variables · dark mode | None (only font variables) · no `.dark` | Only `--background-color` · no `.dark` |
| `lang` / `dir` | ✅ `<html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>` | ⚠️ `<html lang="en">`, no `dir`; i18next |
| Fonts | Already loads Noto Sans Arabic | Playfair Display, DM Sans, Poppins |
| Markdown | `react-markdown ^10.1.0` | — |
| Package manager | npm (`package-lock.json`) | bun (`bun.lock`) |

#### What this means for Hiwar

- **Neither app can run `npx shadcn add <hiwar-url>` today.** Neither has shadcn set up.
- **Learn2UX is a close fit.** Same Next.js major, React 19, TypeScript, Tailwind v4, and it already sets `dir` from the locale. Running `shadcn init` once (adds `components.json`, the `cn` helper, clsx + tailwind-merge, colour variables) makes registry installs work. The app keeps npm; D13 (pnpm) applies to Hiwar only.
- **Donatella is a poor fit.** React 18, Tailwind v3, JavaScript, Vite, no `dir`. Making Hiwar support it would mean a second React version, a second Tailwind major and JS output to test, which doubles the test matrix.

#### Recommendation

1. **Hiwar targets React 19 + Tailwind v4 + shadcn only.** No React 18 or Tailwind v3 support.
2. **P3 (Ask Learn2UX):** run `shadcn init` in Learn2UX when P3 starts, then install Hiwar from the registry. Add a T5.2-style check in that repo.
3. **P4 (Donatella Scout):** build the brand-facing agent and review screen as **its own Next.js app**, not inside the Donatella Vite SPA. It talks to Donatella's data through the MCP server the roadmap already plans. The alternative is upgrading Donatella to React 19 + Tailwind v4 + TS, which is large and touches a live client app; I don't recommend it for the roadmap's timeframe.
4. **Neither app is touched until the security issue below is resolved.**

#### ⚠️ Security finding (outside Hiwar's scope, blocks any work in these repos)

Both repos contain **obfuscated JavaScript appended after a long run of spaces** to legitimate code, wired to run on every dev/build:

| Repo | Files | Wiring | Introduced by |
|---|---|---|---|
| Donatella | `tailwind.config.js` (33 KB), `init` (32 KB, extensionless) | `"dev": "node init && vite"`, `"build": "node init && vite build"` | Commit `1bc8547`, 2026-04-19, author/committer **TutTrue**, unsigned. Its message is about admin categories and doesn't mention tooling. |
| Learn2UX | `postcss.config.mjs` (31.5 KB; ~1 KB real config), `init` (31.9 KB) | `node init` before `dev`, `build` and `start`; PostCSS config also loads on every build | Not determined; last commits on `postcss.config.mjs` are by Mohamedkhaled68 (latest `acd35dd`, 2026-06-07) |

What the hidden code contains (described, not decoded): a hex string array, an XOR + `TextDecoder` string decoder, an array shuffle, and a final call that receives `global` and `require`, shaped like a call to the `Function` constructor. No readable URLs or IPs. This matches a known pattern of malware hidden in JS config files. I didn't decode it, so **I can't say what it does**.

Also seen: Learn2UX has a committed `.env` file (304 bytes, not read) in a public repo. Both repos were last pushed 15 seconds apart (2026-11-28 15:03:10Z / 15:03:18Z).

Local check of `E:\projects` (read-only): `winston` has the same `init` header and `"node init &&"` scripts, but its local `init` is only 867 bytes and has no hidden part: it creates an empty `.tmp` folder, and `.tmp` exists, so it has been run. No other local config file has an oversized line. `hiwar` is clean.

## Recorded decisions — 2026-11-30

| # | Decision | Status | Notes |
|---|---|---|---|
| **D1** | Three releases: 0.1 walking skeleton (≈ 28 h) · 0.2 content + agent UI · 0.3 complete + ship | ✅ Approved | |
| **D2** | Streamdown (+ `@streamdown/code`) as the markdown engine | ✅ **GO** after spike T0.2 (2026-11-30) | Conditions A1–A6 from [spikes/streamdown.md](spikes/streamdown.md) §3 are built into T0.4, T1.4, T2.1, T2.2 and T5.1 |
| **D3** | Ship the **AI SDK adapter only**. The generic SSE adapter's architecture and interface are documented, **not implemented** in v1 | ✏️ Changed → approved | Interface: ARCHITECTURE.md §6 |
| **D4** | One Next.js app with `registry/`; shadcn registry served from the demo; no monorepo, no npm package | ✅ Approved | |
| **D5** | Hiwar tokens mapped onto shadcn CSS variables; new: `--code`, `--warning*`, `--success*` | ✅ Approved | |
| **D6** | Demo fonts: IBM Plex Sans + Noto Sans Arabic + IBM Plex Mono | ✅ Approved | |
| **D7** | Latin digits by default (`-u-nu-latn`), **configurable through `HiwarProvider`** (`numberingSystem="latn" \| "arab"`) | ✅ Approved | |
| **D8** | Assistant replies as documents (no bubble); user message as a bubble on the end side | ✅ Approved | |
| **D9** | Scenario / fixture mode only for releases 0.1–0.3; no live model | ✅ Approved | |
| **D10** | Screenshot baselines and visual regression **gate in CI (Linux)**, plus a **local comparison command** using per-OS baselines | ✏️ Changed → approved | How it works: WORKFLOW.md "Visual tests" |
| **D11** | Teal accent; amber only for approval states; **contrast validated in both themes** | ✅ Approved | Validated 2026-11-30: all text pairs pass AA. `border/strong` was 1.66:1 / 1.86:1 and is now `#8F887C` / `#756E62` (≥ 3:1). Details: DESIGN.md "Contrast". |
| **D12** | Hiwar targets **React 19 + Tailwind v4 + shadcn only**. P3: run `shadcn init` in Learn2UX when P3 starts. P4: Donatella Scout is **its own Next.js app**, not inside the Donatella Vite SPA. Neither repo is touched until the security finding is resolved. | ✅ Approved (after investigation) | Facts and security finding: "D12 investigation" above |
| **D13** | pnpm everywhere in Hiwar (local, CI, Vercel); consumer apps keep their own package manager | ✅ Approved | |
| **D14** | **Code blocks are fully LTR, header included**, in both UI directions; only their labels are translated | ✅ Approved 2026-11-30 | Replaces "header chrome mirrors with the UI". Mirroring needs a `pre` override, which drops Streamdown's highlighting (spike Q5). |
| **D15** | `streamdown@2.8.1` and `@streamdown/code@2.0.1` (exact versions) and their Tailwind `@source` lines stay on `main` from T0.2 | ✅ Approved 2026-11-30 | T1.4 uses them next; avoids removing and re-adding |
| **D16** | **Source links open directly**, without the confirmation that other links in a reply get (A5). The preview and the source list show each source's address next to its link, and only `http(s)` addresses become links | ✅ Approved 2026-12-14 (owner, after reviewing the build and the registry install) | Answers AUDIT M6. The confirmation is there because a link's text can hide where it goes; a source shows its address. If rejected, source links reuse the reply's dialog |
| **D17** | **First public release, portfolio-first.** Hiwar is released as open source under the **MIT license** (copyright 2026 Mohamed Elemshaty), with a small website and docs inside the existing app. No long-term product roadmap: the release adds no component features, and later work comes from [BACKLOG.md](BACKLOG.md) only if real use asks for it | ✅ Approved 2026-12-14 (owner) | Plan: TASKS.md M6. Making the repo public and publishing the release wait for the owner's explicit approval (R6) |
| **D18** | **First public version is `0.3.0`.** D1 named three internal releases, 0.1–0.3, and none was tagged or published. The public release ships exactly the 0.3 feature set, so it takes that number; pre-1.0 says the API may still change. The version lives in `package.json`, `CHANGELOG.md` and the git tag `v0.3.0` (registry items have no version field) | ✅ Approved 2026-12-14 (owner, at R6: published as v0.3.0) | Not 1.0.0: one maintainer, no outside users yet, and the API has not been used outside the demo |
| **D19** | **Website shape.** Home at `/{locale}` (ar and en), the demo moves to `/{locale}/demo`, docs at `/en/docs` in **English only** for 0.3 (`/ar/docs/*` redirects there), plain Next.js pages (no docs framework, no new dependency) | ✅ Approved 2026-12-14 (built in R3, released in v0.3.0) | Arabic docs are backlog item 4. The demo's old address `/ar` becomes the Arabic home, which links to the demo |
| **D20** | **The live demo answers with a real model (Groq); D9 stays for the library and the tests.** The demo opens on a live Groq chat with suggested questions; the recorded scenarios stay behind suggestions (tool call, approval, sources, error: what a model without tools can't produce) and behind `?scenario=<id>`, on the unchanged `/api/chat`. Hiwar imports no provider: `@ai-sdk/groq` is a dependency of the website only, used by `POST /api/live`. The route fixes the model, limits input and output, and keeps `GROQ_API_KEY` on the server. Rate limiting per visitor is a Vercel Firewall rule, not code (an in-memory limiter does not hold across serverless instances) | ✅ Approved 2026-12-16 (built in #37, the demo opens on it since #39) | Reverses D9 for the demo only. A store-backed limiter (such as Redis) was not added: it would be new infrastructure and needs its own approval |

## Rules that came out of this review

- **Scope:** no new tools, abstractions or dependencies without a stated need in the task that adds them.
- **Bidi:** a number + Latin unit after Arabic text reorders (`الحد 10 MB` renders as `MB 10`). Format sizes and units with `Intl.NumberFormat` unit style, or isolate them in `<bdi>` (found in the Figma review; covered by T1.1 tests).
