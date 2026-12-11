import { describe, expect, it } from 'vitest';
import { formatToolValue } from './tool-value';

describe('formatToolValue', () => {
  it.each([
    ['a string, as it is (not quoted)', 'Found 3 lessons', 'Found 3 lessons'],
    ['an empty string', '', ''],
    ['a string that is JSON text', '{"a":1}', '{"a":1}'],
    ['a number', 42, '42'],
    ['a boolean', false, 'false'],
    ['null', null, 'null'],
  ])('%s', (_case, value, expected) => {
    expect(formatToolValue(value)).toBe(expected);
  });

  it('indents objects and arrays by two spaces', () => {
    expect(formatToolValue({ query: 'cleanup', limit: 3, tags: ['a', 'b'], filter: { draft: false } })).toBe(
      [
        '{',
        '  "query": "cleanup",',
        '  "limit": 3,',
        '  "tags": [',
        '    "a",',
        '    "b"',
        '  ],',
        '  "filter": {',
        '    "draft": false',
        '  }',
        '}',
      ].join('\n'),
    );
    expect(formatToolValue({})).toBe('{}');
    expect(formatToolValue([])).toBe('[]');
  });

  it('keeps Arabic text readable instead of escaping it', () => {
    expect(formatToolValue({ query: 'دالة التنظيف' })).toBe('{\n  "query": "دالة التنظيف"\n}');
  });

  it('shows the part of an input that has arrived, however little', () => {
    // What the AI SDK gives while a tool call's arguments stream: the JSON parsed so far.
    expect(formatToolValue({ query: 'دال' })).toBe('{\n  "query": "دال"\n}');
    expect(formatToolValue({})).toBe('{}');
  });

  it.each([
    ['undefined', undefined, 'undefined'],
    ['a function', function lookup() {}, 'function lookup() {}'],
    ['a symbol', Symbol('x'), 'Symbol(x)'],
    ['a BigInt, which JSON refuses', 10n, '10'],
  ])('shows %s as text, without throwing', (_case, value, expected) => {
    expect(formatToolValue(value)).toBe(expected);
  });

  it('does not throw for a cycle, or for a cycle with no prototype', () => {
    const cycle: Record<string, unknown> = { name: 'loop' };
    cycle.self = cycle;
    expect(formatToolValue(cycle)).toBe('[object Object]');

    const bare = Object.create(null) as Record<string, unknown>;
    bare.self = bare;
    expect(formatToolValue(bare)).toBe('[object Object]');
  });
});
