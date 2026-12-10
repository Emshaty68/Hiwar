// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { rehypeDir } from './rehype-dir';

type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Node[] };
const text = (value: string): Node => ({ type: 'text', value });
const el = (tagName: string, ...children: Node[]): Node => ({ type: 'element', tagName, properties: {}, children });
const run = (...children: Node[]) => {
  const root: Node = { type: 'root', children };
  rehypeDir()(root as never);
  return root;
};
const dirOf = (node: Node | undefined) => node?.properties?.dir;

describe('rehypeDir', () => {
  it('gives a Latin-first Arabic paragraph RTL and its inline code LTR', () => {
    const code = el('code', text('useEffect'));
    const p = el('p', text('React يشغّلها قبل '), code, text(' عند الإزالة'));
    run(p);
    expect(dirOf(p)).toBe('rtl');
    expect(dirOf(code)).toBe('ltr');
  });

  it('gives each item of a mixed list its own direction, judged by its own text', () => {
    const nestedEn = el('li', text('nested English item'));
    const nestedAr = el('li', text('عنصر متداخل بالعربية'));
    const items = [
      el('li', text('التثبيت عبر pnpm')),
      el('li', text('Configure '), el('code', text('components.json')), text(' with rtl enabled')),
      // the nested English item must not tip this short Arabic item to LTR
      el('li', text('اختبر المكوّن'), el('ul', nestedEn, el('li', text('another nested English item here')), nestedAr)),
    ];
    run(el('ul', ...items));
    expect(items.map(dirOf)).toEqual(['rtl', 'ltr', 'rtl']);
    expect([dirOf(nestedEn), dirOf(nestedAr)]).toEqual(['ltr', 'rtl']);
  });

  it('judges a loose list item (content wrapped in <p>) by that paragraph', () => {
    const li = el('li', el('p', text('Install it with pnpm')));
    run(el('ul', li));
    expect(dirOf(li)).toBe('ltr');
  });

  it('gives a table one direction and its cells none; text running the other way gets an isolating span', () => {
    const cells = [
      el('th', text('مصفوفة الاعتماديات')),
      el('th', text('متى يعمل التنظيف؟')),
      el('td', el('code', text('[userId]'))),
      el('td', text('When userId changes, and on unmount.')),
    ];
    const table = el(
      'table',
      el('thead', el('tr', cells[0]!, cells[1]!)),
      el('tbody', el('tr', cells[2]!, cells[3]!)),
    );
    run(table);
    expect(dirOf(table)).toBe('rtl');
    expect(cells.map(dirOf)).toEqual([undefined, undefined, undefined, undefined]);
    // Arabic cells match the table, and the code cell is LTR code already: left as they are.
    expect(cells[0]!.children![0]!.type).toBe('text');
    expect(cells[2]!.children![0]!.tagName).toBe('code');
    expect(cells[3]!.children).toEqual([
      { type: 'element', tagName: 'span', properties: { dir: 'ltr' }, children: [text('When userId changes, and on unmount.')] },
    ]);
  });

  it('uses the majority rule in cells too: a Latin-first Arabic cell in an English table is RTL', () => {
    const cell = el('td', text('React هي مكتبة واجهات'));
    const table = el(
      'table',
      el('thead', el('tr', el('th', text('Library')), el('th', text('Description in English here')))),
      el('tbody', el('tr', el('td', text('React')), cell)),
    );
    run(table);
    expect(dirOf(table)).toBe('ltr');
    expect(dirOf(cell)).toBeUndefined();
    expect(cell.children![0]).toMatchObject({ tagName: 'span', properties: { dir: 'rtl' } });
  });

  it('forces code blocks LTR, even inside an Arabic list item', () => {
    const code = el('code', text('const id = setInterval(tick, 1000); // مؤقت'));
    const pre = el('pre', code);
    const li = el('li', text('مثال:'), pre);
    run(el('ul', li));
    expect([dirOf(li), dirOf(pre), dirOf(code)]).toEqual(['rtl', 'ltr', 'ltr']);
  });

  it('leaves elements without letters to inherit', () => {
    const p = el('p', text('2026 — 1,234'));
    const h = el('h2', el('code', text('npm install')));
    run(p, h);
    expect(dirOf(p)).toBeUndefined();
    expect(dirOf(h)).toBeUndefined();
  });

  it('never overwrites an existing dir', () => {
    const p: Node = { type: 'element', tagName: 'p', properties: { dir: 'ltr' }, children: [text('نص عربي')] };
    run(p);
    expect(dirOf(p)).toBe('ltr');
  });
});
