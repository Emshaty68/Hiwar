/**
 * Rehype plugin: a link that Streamdown's sanitizer blocked (T5.1). The sanitizer (rehype-harden)
 * replaces it with `<span title="Blocked URL: undefined">text [blocked]</span>`: English only, and
 * the tooltip names a URL that is already gone. This turns that span into a
 * `<hiwar-blocked-link>text</hiwar-blocked-link>`, and `Markdown` renders it with the text and a
 * label from the strings. Same arrangement as `rehypeCitations`: appended after Streamdown's
 * defaults, so it runs on the sanitized tree.
 */
interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

export const BLOCKED_LINK_TAG = 'hiwar-blocked-link';

const TITLE_PREFIX = 'Blocked URL:';
const SUFFIX = ' [blocked]';

function isBlockedLink(node: HastNode): boolean {
  if (node.type !== 'element' || node.tagName !== 'span') return false;
  const title = node.properties?.title;
  const last = node.children?.at(-1);
  return typeof title === 'string' && title.startsWith(TITLE_PREFIX) && last?.type === 'text' && last.value === SUFFIX;
}

function visit(node: HastNode): void {
  const children = node.children;
  if (!children) return;
  for (const child of children) {
    if (isBlockedLink(child)) {
      child.tagName = BLOCKED_LINK_TAG;
      child.properties = {};
      child.children = child.children!.slice(0, -1);
    } else {
      visit(child);
    }
  }
}

export function rehypeBlockedLinks() {
  return (tree: HastNode) => visit(tree);
}
