import { strongDirection } from '../core/direction';

/**
 * Rehype plugin: per-element text direction, in streaming mode too
 * (docs/spikes/streamdown.md, conditions A1 and A2).
 *
 * Streamdown in streaming mode only sets `dir` once per top-level block, so a list mixing
 * Arabic and English items gets a single direction. This plugin gives each paragraph, list
 * item, heading and quote its own `dir`, using the same majority-of-letters rule as
 * `detectDirection`. Code is always LTR. Elements with no letters (digits, symbols) are left
 * alone and inherit. An existing `dir` is never overwritten.
 *
 * Tables get one direction for the whole table and cells never get `dir`, so every cell
 * aligns to the same edge of its column. When a cell's text runs the other way, its content
 * is wrapped in a `<span dir>`: an isolate that orders that text by its own direction without
 * moving it to the other edge. (The spike's `unicode-bidi: plaintext` on cells also moves the
 * alignment in Chromium, and judges by the first letter instead of the majority.)
 *
 * Appended after Streamdown's default rehype plugins, so it runs on the sanitized tree.
 */
interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/** Not prose: always LTR, and their text never votes. Same set as Streamdown's own pass. */
const CODE_TAGS = new Set(['code', 'kbd', 'pre', 'samp', 'var']);
/** Get a direction from their own text. */
const TEXT_BLOCKS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'dd', 'dt', 'figcaption', 'table']);
/** A list item is judged by its own text: nested lists, tables and quotes have their own direction. */
const LIST_ITEM_SKIP = new Set([...CODE_TAGS, 'ul', 'ol', 'table', 'blockquote']);
const TABLE_CELLS = new Set(['td', 'th']);

function textOf(nodes: readonly HastNode[] | undefined, skip: ReadonlySet<string>): string {
  let text = '';
  for (const node of nodes ?? []) {
    if (node.type === 'text') text += node.value ?? '';
    else if (node.type === 'element' && !(node.tagName && skip.has(node.tagName))) text += textOf(node.children, skip);
  }
  return text;
}

/** `inherited` is the nearest ancestor's `dir`, if any. */
function walk(node: HastNode, inherited: string | undefined): void {
  let current = inherited;
  if (node.type === 'element' && node.tagName) {
    const tag = node.tagName;
    const properties = (node.properties ??= {});
    if (typeof properties.dir === 'string') {
      // Set by the author (raw HTML) or an earlier plugin: keep it.
    } else if (CODE_TAGS.has(tag)) {
      properties.dir = 'ltr';
    } else if (TABLE_CELLS.has(tag)) {
      const dir = strongDirection(textOf(node.children, CODE_TAGS));
      if (dir && dir !== inherited) {
        node.children = [{ type: 'element', tagName: 'span', properties: { dir }, children: node.children ?? [] }];
      }
    } else {
      const skip = tag === 'li' ? LIST_ITEM_SKIP : TEXT_BLOCKS.has(tag) ? CODE_TAGS : undefined;
      const dir = skip && strongDirection(textOf(node.children, skip));
      if (dir) properties.dir = dir;
    }
    if (typeof properties.dir === 'string') current = properties.dir;
  }
  for (const child of node.children ?? []) walk(child, current);
}

export function rehypeDir() {
  return (tree: HastNode) => {
    walk(tree, undefined);
  };
}
