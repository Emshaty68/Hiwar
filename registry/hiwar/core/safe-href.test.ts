// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { safeHref } from './safe-href';

describe('safeHref', () => {
  it.each([
    ['https', 'https://react.dev/learn', 'https://react.dev/learn'],
    ['http', 'http://example.com', 'http://example.com/'],
    ['javascript:', 'javascript:alert(1)', undefined],
    ['mailto:', 'mailto:a@example.com', undefined],
    ['relative', '/x', undefined],
    ['not a URL', 'نص', undefined],
    ['missing', undefined, undefined],
  ])('%s', (_case, url, expected) => {
    expect(safeHref(url)).toBe(expected);
  });
});
