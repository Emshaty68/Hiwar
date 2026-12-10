// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fixtures } from '@/fixtures';
import { firstSentence } from './first-sentence';

describe('firstSentence', () => {
  it.each([
    ['Arabic, ending with a full stop', 'ar', 'يعمل التنظيف قبل كل تشغيل. ثم عند الإزالة.', 'يعمل التنظيف قبل كل تشغيل.'],
    ['Arabic question mark', 'ar', 'هل تعمل الدالة مرتين؟ نعم، في Strict Mode.', 'هل تعمل الدالة مرتين؟'],
    ['English', 'en', 'It runs before the next effect. Then on unmount.', 'It runs before the next effect.'],
    ['no end mark: the whole paragraph', 'ar', 'إليك مثالًا:\n\n```ts\nx();\n```', 'إليك مثالًا:'],
    ['soft line breaks inside a paragraph', 'en', 'One sentence\nover two lines. Next.', 'One sentence over two lines.'],
  ] as const)('%s', (_, locale, markdown, expected) => {
    expect(firstSentence(markdown, locale)).toBe(expected);
  });

  it('removes inline markup: emphasis, code, links, images, citation markers and HTML', () => {
    const markdown = '**The cleanup** runs `before` the _next_ [effect](https://react.dev) ![chart](x.png) <b>run</b> [1]. More.';
    expect(firstSentence(markdown, 'en')).toBe('The cleanup runs before the next effect chart run.');
  });

  it('keeps underscores and asterisks inside words', () => {
    expect(firstSentence('Call set_interval_ms with 2*3*4 ms. Done.', 'en')).toBe('Call set_interval_ms with 2*3*4 ms.');
  });

  it.each([
    ['a heading', '## الخلاصة\nنص الفقرة.', 'الخلاصة'],
    ['a list item', '- First item. Still first\n- Second item.', 'First item.'],
    ['a numbered item with a task box', '1. [x] Done already. Yes', 'Done already.'],
    ['a quote', '> Quoted text. More.', 'Quoted text.'],
  ])('a reply that starts with %s', (_, markdown, expected) => {
    expect(firstSentence(markdown, 'en')).toBe(expected);
  });

  it('skips code blocks, tables and rules before the first prose', () => {
    const markdown = [
      '```ts',
      'const a = 1. // not a sentence',
      '```',
      '',
      '| a | b |',
      '|---|---|',
      '| 1 | 2 |',
      '',
      '---',
      '',
      'After the table. More.',
    ].join('\n');
    expect(firstSentence(markdown, 'en')).toBe('After the table.');
  });

  it('is empty when there is no prose at all', () => {
    expect(firstSentence('', 'ar')).toBe('');
    expect(firstSentence('```\ncode only\n```', 'ar')).toBe('');
  });

  it('cuts a long sentence at a space and adds an ellipsis', () => {
    const long = `${'كلمة '.repeat(60).trim()}.`;
    const out = firstSentence(long, 'ar', 40);
    expect(out.endsWith('…')).toBe(true);
    expect(Array.from(out).length).toBeLessThanOrEqual(41);
    expect(out).not.toMatch(/\s…$/);
    expect(long.startsWith(out.slice(0, -1))).toBe(true);
  });

  it.each(Object.keys(fixtures))('gives plain text for the %s fixture', (id) => {
    const fixture = fixtures[id as keyof typeof fixtures];
    const out = firstSentence(fixture.reply, fixture.locale);
    expect(out.length).toBeGreaterThan(10);
    expect(out).not.toMatch(/[*`#|[\]]/);
  });
});
