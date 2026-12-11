// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CITATION_TAG, citationNumber, rehypeCitations } from './rehype-citations';

type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Node[] };

const text = (value: string): Node => ({ type: 'text', value });
const el = (tagName: string, ...children: Node[]): Node => ({ type: 'element', tagName, properties: {}, children });
const root = (...children: Node[]): Node => ({ type: 'root', children });

function run(tree: Node): Node {
  rehypeCitations()(tree);
  return tree;
}

/** The paragraph's children as `text` strings and `{n}` for each citation element. */
function summary(node: Node): string[] {
  return (node.children ?? []).map((child) =>
    child.tagName === CITATION_TAG
      ? `{${String(child.properties?.dataIndex)}:${child.children?.[0]?.value}}`
      : child.type === 'text'
        ? (child.value ?? '')
        : `<${child.tagName}>`,
  );
}

describe('rehypeCitations', () => {
  it('turns each [n] in prose into a citation element that keeps the marker as its text', () => {
    const p = el('p', text('قبل كل تشغيل [1]، وعند الإزالة [1][2]. انتهى [12]'));
    run(root(p));
    expect(summary(p)).toEqual(['قبل كل تشغيل ', '{1:[1]}', '، وعند الإزالة ', '{1:[1]}', '{2:[2]}', '. انتهى ', '{12:[12]}']);
  });

  it('reads Arabic-Indic digits', () => {
    const p = el('p', text('المصدر [١] والمصدر [١٢]'));
    run(root(p));
    expect(summary(p)).toEqual(['المصدر ', '{1:[١]}', ' والمصدر ', '{12:[١٢]}']);
  });

  it.each([
    ['zero', '[0]'],
    ['a leading zero', '[01]'],
    ['three digits', '[100]'],
    ['a list of numbers', '[1, 2]'],
    ['spaces', '[ 1 ]'],
    ['letters', '[a]'],
    ['an unclosed bracket', '[1'],
  ])('leaves %s as text', (_case, marker) => {
    const p = el('p', text(`نص ${marker} نص`));
    run(root(p));
    expect(summary(p)).toEqual([`نص ${marker} نص`]);
  });

  it('finds markers inside inline formatting, list items and table cells', () => {
    const strong = el('strong', text('مهم [1]'));
    const cell = el('td', text('[2]'));
    run(root(el('p', strong), el('ul', el('li', text('بند [1]'))), el('table', el('tr', cell))));
    expect(summary(strong)).toEqual(['مهم ', '{1:[1]}']);
    expect(summary(cell)).toEqual(['{2:[2]}']);
  });

  it.each(['code', 'pre', 'kbd', 'samp', 'var', 'a'])('never touches the text of <%s>', (tag) => {
    const inner = el(tag, text('items[1] [2]'));
    run(root(el('p', inner)));
    expect(summary(inner)).toEqual(['items[1] [2]']);
  });

  it('skips a code block, inner elements included', () => {
    const code = el('code', el('span', text('const a = items[1];')));
    run(root(el('pre', code)));
    expect(summary(code.children![0]!)).toEqual(['const a = items[1];']);
  });
});

describe('citationNumber', () => {
  it.each([
    ['1', 1],
    ['12', 12],
    ['٣', 3],
    ['١٠', 10],
    ['٩٩', 99],
  ])('%s → %i', (digits, n) => {
    expect(citationNumber(digits)).toBe(n);
  });
});
