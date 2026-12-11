/**
 * Rehype plugin: citation markers (T2.3, AUDIT M7). Every `[n]` in a reply's prose becomes a
 * `<hiwar-citation data-index="n">[n]</hiwar-citation>` element. `Markdown` renders it as a
 * `CitationMarker` when the message has source n, and as the text it was otherwise, so `[7]` with
 * no source 7 still reads `[7]`. Code is never touched, and neither is link text (a marker there
 * would put a button inside a link).
 *
 * `n` is 1–99, in Latin or Arabic-Indic digits (`[١]`, D7), without a leading zero.
 *
 * Which sources exist is checked when rendering, not here, so the plugin list never changes: a
 * marker appears as soon as its source arrives, even after the text that cites it, and Streamdown
 * never has to process the reply again for it (its memo doesn't compare plugin lists anyway).
 *
 * Appended after Streamdown's default rehype plugins, like `rehypeDir`, so it runs on the
 * sanitized tree. The spike did this in remark (docs/spikes/streamdown.md, appendix), but then the
 * element has to pass sanitize through Streamdown's `allowedTags`, which Streamdown 2.8 applies
 * only with its default rehype plugins (ours add `rehypeDir`) and which turns off its incremental
 * repair of streaming markdown. After sanitize neither matters, and a `<hiwar-citation>` written
 * by the model as raw HTML is still removed.
 */
interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

export const CITATION_TAG = 'hiwar-citation';

const MARKER = /\[([1-9١-٩][0-9٠-٩]?)\]/g;

/** Their text isn't prose: code, and links. */
const SKIP = new Set(['a', 'code', 'kbd', 'pre', 'samp', 'var']);

/** The number written in Latin (0–9) or Arabic-Indic (٠–٩) digits. */
export function citationNumber(digits: string): number {
  let n = 0;
  for (const char of digits) {
    const code = char.charCodeAt(0);
    n = n * 10 + (code >= 0x0660 && code <= 0x0669 ? code - 0x0660 : code - 0x30);
  }
  return n;
}

export function rehypeCitations() {
  return (tree: HastNode) => {
    walk(tree);
  };
}

function walk(node: HastNode): void {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => {
    if (child.type === 'text') return split(child.value ?? '');
    if (child.type === 'element' && !(child.tagName && SKIP.has(child.tagName))) walk(child);
    return [child];
  });
}

function split(value: string): HastNode[] {
  const nodes: HastNode[] = [];
  let last = 0;
  for (const match of value.matchAll(MARKER)) {
    if (match.index > last) nodes.push({ type: 'text', value: value.slice(last, match.index) });
    nodes.push({
      type: 'element',
      tagName: CITATION_TAG,
      properties: { dataIndex: String(citationNumber(match[1]!)) },
      children: [{ type: 'text', value: match[0] }],
    });
    last = match.index + match[0].length;
  }
  if (last === 0) return [{ type: 'text', value }];
  if (last < value.length) nodes.push({ type: 'text', value: value.slice(last) });
  return nodes;
}
