# Spike T0.2: Streamdown with Arabic and English content

Date: 2026-11-30 · Versions: `streamdown@2.8.1`, `@streamdown/code@2.0.1` (Shiki) · Next.js 16.4.6, React 19.3.1, Chromium (Playwright 1.65)

**Verdict: GO.** Streamdown passes the D2 condition. Keep it as Hiwar's markdown engine, with **six adjustments** (§3) that T1.4, T2.1, T2.3 and T5.1 must build in. Two of them change the design and need your approval (§4).

## 1. How this was tested

- A throwaway page (`/ar/spike`, `/en/spike`) rendered 8 samples in both Streamdown modes (`streaming`, `static`), with `dir="auto"`, the Shiki code plugin, a small `[n]` citation plugin and Arabic `translations`. It also rendered 4 cuts of one reply taken mid-stream (`isAnimating`), with `parseIncompleteMarkdown` on and off.
- A Playwright spec visited both locales, recorded each block's `dir` and computed direction, code highlighting, buttons, links, images and raw HTML, clicked a link, and took screenshots.
- The evidence is in [`streamdown/`](streamdown/): `ar-*.jpg` / `en-*.jpg` per sample, `*-report.json` and `*-link-safety-dialog.jpg`.
- The spike page and spec were deleted afterwards. The citation plugin is kept in the appendix for T2.3.

Not covered: real time-based streaming (fixed cut points were used instead), long-thread performance, dark theme, WebKit/Safari, mobile.

## 2. Answers to the T0.2 questions

| # | Question | Result | Evidence |
|---|---|---|---|
| 1 | Direction per block, including `React هي مكتبة…` (Latin first) | ✅ **RTL in both modes.** Streamdown counts the majority of strong characters, so a leading English word doesn't flip the line. Native HTML `dir="auto"` gets this wrong. English with one Arabic word stays LTR. | `*-s1`, `*-s3` |
| 2 | Direction inside lists and tables | ⚠️ **Streaming mode sets one direction per top-level block.** The mixed list came out LTR for every item, Arabic included. **Static mode** sets it per `li`/`td`, which is correct for lists, but for tables it makes code and English cells jump to the other side of their column. | `*-s4`, `*-s6` |
| 3 | Code stays LTR | ✅ Block and inline code are always LTR and highlighted (24 Shiki tokens in s5). An Arabic comment inside code renders in the right order but widely spaced, because the code font has no Arabic letters. | `*-s5` |
| 4 | Unfinished markdown while streaming | ✅ With the default `parseIncompleteMarkdown` (remend): an unclosed `**bold`, a half link URL, half a table row and an open ```` ``` ```` all render cleanly, and code highlights while still open. ❌ With it off, raw `**` and `[text](https://…` show. | `*-c1`…`*-c4` |
| 5 | Custom code-block header without losing highlighting | ⚠️ **Overriding `components.pre` drops highlighting** (0 tokens). That contradicts the forum advice I found earlier. Customising through `translations` (the copy label became "نسخ الكود"), `controls`, `icons` and `lineNumbers` keeps it. The built-in header doesn't mirror in RTL: the whole block, header included, is LTR. | `*-s5`, `*-s9` |
| 6 | `[n]` → component through a remark plugin | ✅ A 40-line, dependency-free plugin (appendix) turned `[1]` and `[2]` into `<cite-ref>` buttons. `[7]` (no such source) stays text. `items[1]` in inline code and the code block are untouched. Needs `allowedTags={{ 'cite-ref': ['data-index'] }}` + `components={{ 'cite-ref': … }}`. | `*-s7` |
| 7 | Link safety and untrusted output | ✅ The `javascript:` link becomes "[blocked]". `<script>` and `onerror` are removed, and `<b>` is kept. ✅ External links open a confirmation (full URL, Copy link, Open link). ⚠️ The confirmation has **no `role="dialog"` or `aria-modal`** (the backdrop is `role="button"`) and is English unless translated. ⚠️ **A remote image is requested** (`https://example.com/pixel.png`), so tracking pixels would load. | `*-s8`, `*-link-safety-dialog.jpg` |

Also learned:
- Streamdown's default plugins are remark `gfm`, `codeMeta` and rehype `raw`, `sanitize`, `undoubleClobberPrefix`, `harden`. Passing `remarkPlugins` **replaces** the defaults, so ours must be added after `Object.values(defaultRemarkPlugins)`.
- `detectTextDirection(text)` is exported. `core/direction.ts` stays our own (core can't import a React package), but a unit test can check that both give the same answer.
- **Types:** overrides for custom tags take `Record<string, unknown> & ExtraProps`; overrides for HTML tags take that element's props `& ExtraProps`. Annotate the map as `Components`, or TypeScript rejects it.
- Tailwind needs `@source` lines for `streamdown/dist` and `@streamdown/code/dist` (now in `app/globals.css`).

## 3. Adjustments Hiwar must build in

| # | Adjustment | Where | Why |
|---|---|---|---|
| A1 | **Own rehype plugin that sets `dir` per `p`, `li`, `h1–h6`, `blockquote`**, using the same majority rule, in both modes | T1.4 | Streaming mode otherwise gives a mixed list one direction (Q2). Not built in the spike: T1.4 must prove it with the s4 fixture. Fallback: switch to `mode="static"` once the message is complete. |
| A2 | **Tables: one direction for the whole table + `unicode-bidi: plaintext` on cells**, not per-cell `dir` | T1.4 / T2.2 | Per-cell direction makes columns ragged (Q2, s6 static). **T1.4:** `plaintext` turned out ragged too (cells align to their own direction), so cell text is isolated in a `<span dir>` instead; see ARCHITECTURE §5. |
| A3 | **Don't override `pre`/`code`.** Style code blocks through `translations`, `controls` (turn off download), `icons`, `lineNumbers` and CSS | T2.1 | Overriding drops highlighting (Q5) |
| A4 | **Block remote images**: override `components.img` with a non-loading placeholder (alt text + "image blocked") | T1.4 | Stops tracking pixels (Q7) |
| A5 | **Our own accessible link confirmation** through `linkSafety.renderModal` (Radix Dialog, `role="dialog"`, focus trap, Arabic/English text). `onLinkCheck` skips it for allow-listed hosts (e.g. the citation source domain). | T1.4 (wiring), T5.1 (a11y check) | Streamdown's modal has no dialog semantics (Q7) |
| A6 | **Arabic fallback in the code font stack**, e.g. `"IBM Plex Mono", "Noto Sans Arabic", monospace` | T0.4 | Arabic comments in code render widely spaced (Q3) |

All Streamdown UI strings go through `translations`, fed from `core/strings.ts` (ar/en).

## 4. Decisions (all approved 2026-11-30: D2 GO, D14, D15 in DECISIONS.md)

1. **D2 → recorded as GO**, with A1–A6 as conditions on the tasks above.
2. **Design change: the code block header doesn't mirror in RTL.** DESIGN.md says "header chrome mirrors with the UI". Streamdown keeps the whole block LTR, and mirroring it would mean overriding `pre`, which loses highlighting (A3). Proposal: accept a fully LTR code block (language on the left, buttons on the right) in both directions, and update DESIGN.md and Figma. Alternative: keep the requirement and investigate Streamdown's exported `CodeBlock*` parts in T2.1 (time-boxed to 2 h).
3. **Keep the `streamdown` and `@streamdown/code` dependencies and `@source` lines on `main` now**, since T1.4 uses them next. The alternative is to remove them and add them back in T1.4.

## Appendix: citation remark plugin (from the spike, for T2.3)

```ts
type MdNode = { type: string; value?: string; children?: MdNode[]; data?: Record<string, unknown> };
const MARKER = /\[(\d{1,2})\]/g;

export function remarkCitations({ sourceCount }: { sourceCount: number }) {
  function split(value: string): MdNode[] {
    const out: MdNode[] = [];
    let last = 0;
    for (const match of value.matchAll(MARKER)) {
      const n = Number(match[1]);
      if (n < 1 || n > sourceCount) continue; // unknown source: keep "[7]" as text
      const start = match.index ?? 0;
      if (start > last) out.push({ type: 'text', value: value.slice(last, start) });
      out.push({
        type: 'citeRef',
        data: { hName: 'cite-ref', hProperties: { dataIndex: String(n) } },
        children: [{ type: 'text', value: String(n) }],
      });
      last = start + match[0].length;
    }
    if (out.length === 0) return [{ type: 'text', value }];
    if (last < value.length) out.push({ type: 'text', value: value.slice(last) });
    return out;
  }
  function walk(node: MdNode) {
    if (!node.children) return;
    node.children = node.children.flatMap((child) => {
      if (child.type === 'text' && child.value) return split(child.value);
      walk(child); // inlineCode/code have no text children, so code is never touched
      return [child];
    });
  }
  return (tree: MdNode) => walk(tree);
}

// Usage: remarkPlugins={[...Object.values(defaultRemarkPlugins), [remarkCitations, { sourceCount }]]}
//        allowedTags={{ 'cite-ref': ['data-index'] }}  components={{ 'cite-ref': CitationMarker }}
```
