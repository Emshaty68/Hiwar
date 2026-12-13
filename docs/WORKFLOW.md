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
| Visual | Playwright project `visual` (`e2e/visual/`) against the fixture gallery in the built Storybook | Every fixture (ARCHITECTURE §7) in RTL and LTR; the committed Linux baselines gate CI | Comparing with the Linux baselines on Windows (fonts render differently) |
| Workbench | Storybook + addon-a11y | Building and reviewing components in isolation | Gating CI (only `storybook build` runs) |

## Visual tests (D10)

`e2e/visual/fixtures.spec.ts` takes a screenshot of every fixture (ARCHITECTURE.md §7) twice, in Arabic (RTL) and in English (LTR), light theme. It opens the fixture gallery, the Storybook story `Hiwar/Fixtures` (`fixtures/fixtures.stories.tsx`), which shows the question and the finished reply as the app would, and waits for the fonts and, in code blocks, for Shiki's colours. `pnpm e2e` leaves these tests out and `pnpm visual` runs them. Like `pnpm e2e`, it builds and starts the app and Storybook, or reuses them if they already run on ports 3100 and 6106.

Screenshots are stored per platform (`playwright.config.ts`):

```ts
snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{testFilePath}/{arg}{ext}',
// e2e/__screenshots__/linux/visual/fixtures.spec.ts/ar-table-rtl.png
```

| | Linux baselines (`__screenshots__/linux/`) | Your Windows baselines (`__screenshots__/win32/`) |
|---|---|---|
| Who creates them | The "Update visual baselines" workflow only | You, locally |
| In git | ✅ committed, **this is the gate** | ❌ git-ignored |
| Command | CI job `visual` | `pnpm visual:baseline` then `pnpm visual` |

On CI, a missing baseline fails its test instead of being written (`updateSnapshots: 'none'`), so a new fixture needs its Linux baselines before CI passes.

**Local comparison, when you need it:**
1. On `main` (or before your change): `pnpm visual:baseline` (runs the visual tests with `--update-snapshots`, writes win32 baselines).
2. On your branch: `pnpm visual` compares against them. Open `pnpm exec playwright show-report` to see the diffs side by side.

**When CI's visual job fails:** download the `visual-report` artifact from the run. It holds the expected, actual and diff images. If the change is intended, update the Linux baselines:

- **On a pull request:** add the label `update-visual-baselines` to it.
- **On any other branch:** Actions → Update visual baselines → Run workflow, then pick the branch. GitHub offers this only for workflows already on `main`, and the workflow refuses `main` itself.

The workflow renders every fixture on Linux from an empty folder, so screenshots of removed fixtures go too. It commits them to the branch as `test(visual): update the Linux baselines` (author github-actions[bot]), starts CI on that commit, and takes the label off again. Its push also leaves a `pull_request` run of CI waiting for approval on the PR: it repeats the run the workflow starts, so leave it. Left alone, it ends red after a while ("This workflow run required approval but was not approved before it expired"); that is expected, and the run the workflow started is the one that counts. Pull before your next push. It runs in two jobs: `render` builds and runs the branch's code with a read-only token; `commit` runs none of it and pushes only PNG files under `e2e/__screenshots__/linux/`. Pull requests from forks are skipped. Look at the new screenshots in the PR's diff before you merge: they become the gate. The label needs to exist once in the repo (Issues → Labels → New label).

No Docker. If Windows and Linux ever disagree in a way that matters, the official Playwright Docker image is the fallback, and only then.

## CI (`.github/workflows/ci.yml`)

```
on: pull_request, push to main, workflow_dispatch (so "Update visual baselines" can start it)
jobs:
  checks:  pnpm install --frozen-lockfile → lint → typecheck → test (Vitest) → next build → storybook build
  e2e:     needs checks → build app + Storybook → playwright install chromium → e2e (projects "app" and "storybook", + axe), upload playwright-report on failure
  visual:  needs checks → build app + Storybook → playwright install chromium → pnpm visual against the Linux baselines, upload visual-report on failure
  registry: needs checks → pnpm registry:check (shadcn build → serve it → fresh Next.js app → shadcn init → add 3 items → next build)

update-visual-baselines.yml (label "update-visual-baselines" on a PR, or Run workflow on a branch):
  render:  read-only → build app + Storybook → pnpm visual:baseline from an empty folder → artifact linux-baselines
  commit:  needs render, runs no repo code → PNGs under e2e/__screenshots__/linux only → commit to the branch → start CI → remove the label
```

CI reads the Node version from `.node-version` (26, same as local via fnm and Vercel's default; AI SDK 7 needs ≥ 22). Chromium only; `pnpm e2e` runs the `app` (desktop), `mobile` (375 × 812, touch) and `storybook` projects.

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
