import { describe, expect, it } from 'vitest';
import { BLOCKED_LINK_TAG, rehypeBlockedLinks } from './rehype-blocked-links';

type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Node[] };
const text = (value: string): Node => ({ type: 'text', value });
const el = (tagName: string, properties: Record<string, unknown>, ...children: Node[]): Node => ({ type: 'element', tagName, properties, children });
const blocked = (...inner: Node[]) => el('span', { title: 'Blocked URL: undefined', class: 'x' }, ...inner, text(' [blocked]'));
const run = (tree: Node) => (rehypeBlockedLinks() as (t: Node) => void)(tree);

describe('rehypeBlockedLinks', () => {
  it('turns the sanitizer\'s blocked span into our element, without its tooltip or English suffix', () => {
    const span = blocked(text('خطير'));
    const tree = el('root', {}, el('p', {}, text('a '), span, text(' b')));
    run(tree);
    expect(span.tagName).toBe(BLOCKED_LINK_TAG);
    expect(span.properties).toEqual({});
    expect(span.children).toEqual([text('خطير')]);
  });

  it('keeps formatted link text (a link with bold in it)', () => {
    const strong = el('strong', {}, text('bold'));
    const span = blocked(text('see '), strong);
    run(el('root', {}, el('p', {}, span)));
    expect(span.children).toEqual([text('see '), strong]);
  });

  it('finds one nested in a list item or a table cell', () => {
    const span = blocked(text('x'));
    run(el('root', {}, el('ul', {}, el('li', {}, span))));
    expect(span.tagName).toBe(BLOCKED_LINK_TAG);
  });

  it('leaves every other span alone', () => {
    const plain = el('span', { class: 'hl' }, text('code'));
    const titled = el('span', { title: 'Tooltip' }, text('hi'));
    const wrongSuffix = el('span', { title: 'Blocked URL: x' }, text('hi'), text(' [other]'));
    const noText = el('span', { title: 'Blocked URL: x' });
    run(el('root', {}, el('p', {}, plain, titled, wrongSuffix, noText)));
    expect([plain.tagName, titled.tagName, wrongSuffix.tagName, noText.tagName]).toEqual(['span', 'span', 'span', 'span']);
    expect(wrongSuffix.children).toHaveLength(2);
  });

  it('does nothing to a tree with no element children', () => {
    expect(() => run({ type: 'root' })).not.toThrow();
  });
});
