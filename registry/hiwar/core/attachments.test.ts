import { describe, expect, it } from 'vitest';
import { type AttachmentRules, checkFiles, DEFAULT_ACCEPT, matchesAccept } from './attachments';

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });
const rules: AttachmentRules = { accept: DEFAULT_ACCEPT, maxBytes: 100, maxFiles: 2 };

describe('matchesAccept', () => {
  it('takes exact types, wildcards and extensions', () => {
    expect(matchesAccept(file('a.pdf', 'application/pdf'), ['application/pdf'])).toBe(true);
    expect(matchesAccept(file('a.png', 'image/png'), ['image/*'])).toBe(true);
    expect(matchesAccept(file('a.md', ''), ['.md'])).toBe(true);
    expect(matchesAccept(file('A.MD', ''), ['.md'])).toBe(true);
  });

  it('turns away what no rule names', () => {
    expect(matchesAccept(file('a.zip', 'application/zip'), DEFAULT_ACCEPT)).toBe(false);
    expect(matchesAccept(file('a.exe', ''), DEFAULT_ACCEPT)).toBe(false);
    // The wildcard is a prefix with its slash: "imagery/x" is not "image/*".
    expect(matchesAccept(file('a', 'imagery/x'), ['image/*'])).toBe(false);
  });

  it('takes anything when there are no rules', () => {
    expect(matchesAccept(file('a.zip', 'application/zip'), [])).toBe(true);
  });
});

describe('checkFiles', () => {
  it('passes files that fit', () => {
    expect(checkFiles([file('a.png', 'image/png')], 0, rules).map((c) => c.problem)).toEqual([undefined]);
  });

  it('names the problem: type, size, count', () => {
    const result = checkFiles(
      [file('a.zip', 'application/zip'), file('big.png', 'image/png', 101), file('1.png', 'image/png'), file('2.png', 'image/png'), file('3.png', 'image/png')],
      0,
      rules,
    );
    expect(result.map((c) => c.problem)).toEqual(['type', 'size', undefined, undefined, 'count']);
  });

  it('allows exactly maxBytes, and counts files already waiting', () => {
    expect(checkFiles([file('a.png', 'image/png', 100)], 0, rules)[0]?.problem).toBeUndefined();
    expect(checkFiles([file('a.png', 'image/png')], 2, rules)[0]?.problem).toBe('count');
  });

  it('judges type before size', () => {
    expect(checkFiles([file('a.zip', 'application/zip', 500)], 0, rules)[0]?.problem).toBe('type');
  });

  it('does not count a rejected file against the limit', () => {
    const result = checkFiles([file('big.png', 'image/png', 500), file('a.png', 'image/png'), file('b.png', 'image/png')], 0, rules);
    expect(result.map((c) => c.problem)).toEqual(['size', undefined, undefined]);
  });
});
