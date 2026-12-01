# Hiwar workflow

Lightweight on purpose: GitHub, one branch per task, CI as the gate. No Jira, Linear, Docker or extra agents.

## The loop for every task

1. **Issue.** One GitHub issue per task in `TASKS.md`, copied with its objective, acceptance criteria and tests. Labels: `M0`…`M5`, `size:S|M|L`, `type:feat|fix|test|docs|spike`.
2. **Branch.** `t1.3-ai-sdk-adapter` from `main`.
3. **Build in small commits** using Conventional Commits:
   `feat(adapter): map tool parts to HiwarPart` · `test(direction): cover Latin-first Arabic lines` · `docs(architecture): record AI SDK v7 tool states`
4. **Run the checks locally:** `pnpm lint && pnpm typecheck && pnpm test`, plus `pnpm e2e` when UI changed.
5. **Self-review the diff** with the PR template checklist (below) before asking for review.
6. **PR → CI green → review → squash-merge.** The PR title becomes the commit on `main`.
7. **Update docs** in the same PR when the architecture or a decision changes.

`main` is protected: no direct pushes, CI must pass. Vercel gives every PR a preview URL, so you can check behaviour in the browser.

## Board

A GitHub Project with four columns: **Todo · In progress · In review · Done**. Keep at most one card in "In progress".

## Tests: what goes where

| Kind | Tool | Use it for | Not for |
|---|---|---|---|
| Unit | Vitest | `core/*`, `toHiwar`, the citation plugin, fixture folding | Anything that needs layout |
| Component | Vitest + Testing Library (jsdom) | States, callbacks, keyboard, ARIA, `dir` attributes | Scrolling, visual bidi |
| End-to-end | Playwright | Real streaming through `useChat`, stop / retry / approve, scrolling, clipboard, files | Logic already unit-tested |
| Accessibility | `@axe-core/playwright` | Every page in `ar`/`en` × light/dark | Text order, meaning |
| Component checks | Playwright project `storybook` (`e2e/storybook/`) against the built Storybook, served by `vite preview` | Token values, fonts, axe on component stories in all 4 direction × theme combinations | Behaviour that needs the real chat flow |
| Visual | Playwright `toHaveScreenshot` | Each bidi fixture × direction (CI Linux baselines only) | Running locally on Windows |
| Workbench | Storybook + addon-a11y | Building and reviewing components in isolation | Gating CI (only `storybook build` runs) |

## Visual tests (D10)

Playwright already stores screenshots per platform. Configure it once (in T2.2):

```ts
// playwright.config.ts
snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{testFilePath}/{arg}{ext}',
```

| | Linux baselines (`__screenshots__/linux/`) | Your Windows baselines (`__screenshots__/win32/`) |
|---|---|---|
| Who creates them | CI only | You, locally |
| In git | ✅ committed, **this is the gate** | ❌ git-ignored |
| Command | CI job `visual` | `pnpm visual:baseline` then `pnpm visual` |

**Local comparison, when you need it:**
1. On `main` (or before your change): `pnpm visual:baseline` (runs the visual tests with `--update-snapshots`, writes win32 baselines).
2. On your branch: `pnpm visual` compares against them. Open `pnpm exec playwright show-report` to see the diffs side by side.

**When CI's visual job fails:** download the `playwright-report` artifact from the run. It holds the expected, actual and diff images. If the change is intended, run the `Update visual baselines` workflow (manual trigger), which commits new Linux baselines to your branch.

No Docker. If Windows and Linux ever disagree in a way that matters, the official Playwright Docker image is the fallback, and only then.

## CI (`.github/workflows/ci.yml`)

```
on: pull_request, push to main
jobs:
  checks:  pnpm install --frozen-lockfile → lint → typecheck → test (Vitest) → next build → storybook build
  e2e:     needs checks → build app + Storybook → playwright install chromium → e2e (projects "app" and "storybook", + axe), upload report on failure
  visual:  needs checks → screenshot tests (Linux), upload diffs on failure      ← from T2.2
  update-visual-baselines (manual): run with --update-snapshots, commit linux baselines to the branch
  registry: needs checks → shadcn build → install into scratch app → build   ← from T5.2
```

CI reads the Node version from `.node-version` (26, same as local via fnm and Vercel's default; AI SDK 7 needs ≥ 22). Chromium only until T4.3 adds a mobile project.

## PR template checklist

- [ ] Matches the task's acceptance criteria (paste them)
- [ ] Tests added or updated, and I ran them (paste the summary line)
- [ ] Checked in `ar` and `en`, light and dark (Storybook or preview URL)
- [ ] No physical CSS (`ml-`, `left-`, `text-left`) in `registry/`
- [ ] `ui/` imports nothing from `ai` or `@ai-sdk/*`
- [ ] Docs updated if architecture or a decision changed

## Working with Claude Code on this repo

- One task per session or PR. Start by pasting the issue.
- Claude shows the plan for the task, implements it, runs the relevant tests and reports the real output. A test isn't claimed to pass unless it was run.
- Anything that changes `ARCHITECTURE.md` or a decision in `DECISIONS.md` needs your approval first.
- Claude reviews its own diff before calling a task done, and lists anything not verified.
