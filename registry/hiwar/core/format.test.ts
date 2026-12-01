import { describe, expect, it } from 'vitest';
import { formatFileSize, formatNumber, localeTag, pluralCategory } from './format';

const ARABIC_INDIC_DIGIT = /[٠-٩]/;

describe('localeTag', () => {
  it('pins the numbering system, Latin by default (D7)', () => {
    expect(localeTag('ar')).toBe('ar-u-nu-latn');
    expect(localeTag('ar', 'arab')).toBe('ar-u-nu-arab');
    expect(localeTag('en')).toBe('en-u-nu-latn');
  });
});

describe('formatNumber', () => {
  it('uses Latin digits in Arabic by default', () => {
    expect(formatNumber('ar', 1234.5)).toBe('1,234.5');
    expect(formatNumber('ar', 1234.5)).not.toMatch(ARABIC_INDIC_DIGIT);
  });

  it('uses Arabic-Indic digits when asked', () => {
    expect(formatNumber('ar', 1234.5, { numberingSystem: 'arab' })).toBe('١٬٢٣٤٫٥');
  });

  it('formats English with Latin digits', () => {
    expect(formatNumber('en', 1234.5)).toBe('1,234.5');
  });

  it('passes Intl options through', () => {
    expect(formatNumber('en', 0.256, { style: 'percent' })).toBe('26%');
    expect(formatNumber('ar', 3, { minimumIntegerDigits: 2 })).toBe('03');
  });
});

describe('formatFileSize', () => {
  it.each([
    // [bytes, Arabic, English]
    [1, '1 بايت', '1 byte'],
    [512, '512 بايت', '512 bytes'],
    [240_000, '240 كيلوبايت', '240 kB'],
    [1_500_000, '1.5 ميغابايت', '1.5 MB'],
    [10_000_000, '10 ميغابايت', '10 MB'],
    [2_300_000_000, '2.3 غيغابايت', '2.3 GB'],
  ])('%d bytes → "%s" / "%s"', (bytes, ar, en) => {
    expect(formatFileSize('ar', bytes)).toBe(ar);
    expect(formatFileSize('en', bytes)).toBe(en);
  });

  it('never puts a Latin unit or an abbreviation in Arabic text', () => {
    for (const bytes of [1, 999, 1_000, 999_999, 10_000_000, 5_000_000_000]) {
      const text = formatFileSize('ar', bytes);
      expect(text).not.toMatch(/[A-Za-z]/);
      expect(text).not.toMatch(/م\.ب|غ\.ب/);
    }
  });

  it('respects the numbering system', () => {
    expect(formatFileSize('ar', 10_000_000, { numberingSystem: 'arab' })).toBe('١٠ ميغابايت');
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('rejects %s', (bad) => {
    expect(() => formatFileSize('en', bad)).toThrow(RangeError);
  });
});

describe('pluralCategory', () => {
  it('gives Arabic all six forms', () => {
    expect([0, 1, 2, 3, 11, 100].map((n) => pluralCategory('ar', n))).toEqual(['zero', 'one', 'two', 'few', 'many', 'other']);
  });

  it('gives English one/other', () => {
    expect([0, 1, 2].map((n) => pluralCategory('en', n))).toEqual(['other', 'one', 'other']);
  });
});
