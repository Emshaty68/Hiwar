// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { holdBack } from './hold-back';

describe('holdBack · emphasis', () => {
  it.each([
    ['a bold marker with no text yet', 'هذا **', 'هذا '],
    ['an italic marker at the start of a line', 'سطر\n*', 'سطر\n'],
    ['a strikethrough marker', 'نص ~~', 'نص '],
    ['a marker that is the whole text', '**', ''],
  ])('drops %s', (_case, input, expected) => {
    expect(holdBack(input)).toBe(expected);
  });

  it.each([
    ['a closing marker', '**نص عريض**'],
    ['a marker inside a word', 'snake_'],
    ['text after the marker', 'هذا **نص'],
    ['a marker inside inline code', 'use `**'],
    ['a marker inside an open code fence', '```ts\nconst a = 2 **'],
  ])('keeps %s', (_case, input) => {
    expect(holdBack(input)).toBe(input);
  });
});

describe('holdBack · links', () => {
  it('drops the closing bracket of [text] whose (url) has not started', () => {
    expect(holdBack('ورابط [الدرس]')).toBe('ورابط [الدرس');
    expect(holdBack('صورة ![شعار]')).toBe('صورة ![شعار');
  });

  it.each([
    ['a complete link', 'ورابط [الدرس](https://learn2ux.com/lessons/4)'],
    ['brackets inside inline code', 'القيمة `items[0]'],
    ['text after the brackets', 'المصدر [1] هنا'],
  ])('keeps %s', (_case, input) => {
    expect(holdBack(input)).toBe(input);
  });
});

describe('holdBack · citations (T2.3)', () => {
  it.each([
    ['a citation', 'قبل كل تشغيل [1]'],
    ['two citations', 'عند الإزالة [1][2]'],
    ['a two-digit citation', 'انظر [12]'],
    ['Arabic-Indic digits', 'انظر [١٢]'],
  ])('keeps %s at the end, so its marker shows at once', (_case, input) => {
    expect(holdBack(input)).toBe(input);
  });

  it.each([
    ['an opening bracket', 'قبل كل تشغيل [', 'قبل كل تشغيل '],
    ['a number', 'قبل كل تشغيل [1', 'قبل كل تشغيل '],
    ['two digits', 'انظر [12', 'انظر '],
    ['Arabic-Indic digits', 'انظر [١', 'انظر '],
    ['the second of two', 'عند الإزالة [1][2', 'عند الإزالة [1]'],
  ])('drops %s until its ] arrives', (_case, input, expected) => {
    expect(holdBack(input)).toBe(expected);
  });

  it.each([
    ['three digits', 'انظر [123'],
    ['a leading zero', 'انظر [0'],
    ['text in the brackets', 'انظر [1a'],
    ['an image', 'صورة ![1'],
    ['a bracket inside inline code', 'القيمة `items['],
    ['a number inside an open code fence', '```ts\nconst a = items[1'],
  ])('leaves %s to remend, which is no citation', (_case, input) => {
    expect(holdBack(input)).toBe(input);
  });

  it('treats [0], [100] and an image’s ![1] as text in brackets, like [text]', () => {
    expect(holdBack('انظر [0]')).toBe('انظر [0');
    expect(holdBack('انظر [100]')).toBe('انظر [100');
    expect(holdBack('صورة ![1]')).toBe('صورة ![1');
  });
});

describe('holdBack · tables', () => {
  const header = '| الحالة | النتيجة |';

  it.each([
    ['only its first pipe has arrived', 'مقدمة\n\n| '],
    ['the header is still arriving', 'مقدمة\n\n| الحا'],
    ['only the header has arrived', `مقدمة\n\n${header}`],
    ['the delimiter row has not started', `مقدمة\n\n${header}\n`],
    ['the delimiter row has too few cells', `مقدمة\n\n${header}\n|---|`],
    ['a delimiter cell has no dash yet', `مقدمة\n\n${header}\n|---|:`],
  ])('holds the table back while %s', (_case, input) => {
    expect(holdBack(input)).toBe('مقدمة\n\n');
  });

  it('holds back a table that starts the reply', () => {
    expect(holdBack(`${header}\n|---|`)).toBe('');
  });

  it.each([
    ['the delimiter row is complete', `${header}\n|---|---|`],
    ['the last delimiter cell is still arriving', `${header}\n|---|-`],
    ['a body row is still arriving', `${header}\n|---|---|\n| \`[]\` | عند`],
    ['lines only start with "|"', '| ليس جدولًا\n| ولا هذا'],
    ['a blank line ended the "table"', `${header}\n\nنص`],
    ['the pipes are inside an open code fence', '```md\n| a | b |'],
  ])('shows it when %s', (_case, input) => {
    expect(holdBack(input)).toBe(input);
  });
});

describe('holdBack · as a reply streams in', () => {
  const reply = [
    '## مثال',
    '',
    'هذا **نص عريض** و~~قديم~~ ورابط [الدرس](https://learn2ux.com/lessons/4) و![شعار](https://example.com/a.png).',
    'كما يقول التوثيق [1][2] والدرس [١٢].',
    '',
    '| الحالة | النتيجة |',
    '|:---|---:|',
    '| `[]` | عند الإزالة |',
    '',
    '```ts',
    'const a = 2 ** 3; // [x]',
    '```',
    '',
  ].join('\n');
  const prefixes = Array.from({ length: reply.length + 1 }, (_, end) => reply.slice(0, end));

  it('always returns a prefix of what has arrived', () => {
    const bad = prefixes.filter((text) => !text.startsWith(holdBack(text)));
    expect(bad).toEqual([]);
  });

  // Streamdown repairs only the new tail when the text it gets extends the previous text.
  it('only grows from one update to the next', () => {
    const shrinks = prefixes.slice(1).filter((text, i) => !holdBack(text).startsWith(holdBack(prefixes[i]!)));
    expect(shrinks).toEqual([]);
  });

  it('changes nothing once the whole reply has arrived', () => {
    expect(holdBack(reply)).toBe(reply);
  });
});
