// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { copyText } from './copy-text';
import { createStrings } from './strings';
import type { HiwarPart, HiwarSourcePart } from './types';

const text = (value: string): HiwarPart => ({ type: 'text', text: value });
const source = (index: number, title: string, extra: Partial<HiwarSourcePart> = {}): HiwarSourcePart => ({
  type: 'source',
  index,
  id: `src-${index}`,
  title,
  ...extra,
});

describe('copyText', () => {
  it('is the reply’s markdown as written, its text parts a blank line apart', () => {
    const parts: HiwarPart[] = [
      text('## عنوان\n\n- **أول**\n- ثانٍ\n'),
      { type: 'tool', id: 'call-1', name: 'search_lessons', state: 'done' },
      text('  \n '),
      text('\n\n```ts\nconst x = 1;\n```  \n'),
    ];
    expect(copyText(parts, createStrings('ar'))).toBe('## عنوان\n\n- **أول**\n- ثانٍ\n\n```ts\nconst x = 1;\n```');
  });

  it('keeps the indent of the first line, which can make it code', () => {
    expect(copyText([text('\n    npm install\n')], createStrings('en'))).toBe('    npm install');
  });

  it.each([
    ['ar', 'مصدران:'],
    ['en', '2 sources:'],
  ] as const)('%s: lists the sources at the end, numbered as the markers in the text', (locale, heading) => {
    const parts = [
      text('Cleanup runs before the effect runs again [1], and on unmount [2].'),
      source(1, 'useEffect – React', { url: 'https://react.dev/reference/react/useEffect' }),
      source(2, 'Handbook.pdf', { locator: 'p. 12' }),
    ];
    expect(copyText(parts, createStrings(locale))).toBe(
      [
        'Cleanup runs before the effect runs again [1], and on unmount [2].',
        '',
        heading,
        '1. [useEffect – React](https://react.dev/reference/react/useEffect)',
        '2. Handbook.pdf · p. 12',
      ].join('\n'),
    );
  });

  it('writes a source as a link only when its address is http(s)', () => {
    const parts = [
      text('x'),
      source(1, 'Script', { url: 'javascript:alert(1)' }),
      source(2, 'Mail', { url: 'mailto:a@example.com' }),
    ];
    expect(copyText(parts, createStrings('en')).split('\n').slice(-2)).toEqual(['1. Script', '2. Mail']);
  });

  it('keeps a link whole when its title has brackets or its address has parentheses', () => {
    const parts = [text('x'), source(1, 'Array [MDN]', { url: 'https://en.wikipedia.org/wiki/Array_(data_structure)' })];
    expect(copyText(parts, createStrings('en')).split('\n').at(-1)).toBe(
      '1. [Array \\[MDN\\]](<https://en.wikipedia.org/wiki/Array_(data_structure)>)',
    );
  });
});
