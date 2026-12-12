import { describe, expect, it } from 'vitest';
import { createStrings } from './strings';

describe('createStrings', () => {
  const ar = createStrings('ar');
  const en = createStrings('en');

  it('has the same keys in Arabic and English, none empty', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
    for (const strings of [ar, en]) {
      for (const [key, value] of Object.entries(strings)) {
        if (typeof value === 'string') expect(value, key).not.toBe('');
      }
    }
  });

  it('picks all six Arabic plural forms', () => {
    expect([0, 1, 2, 3, 11, 100].map((n) => ar.sources(n))).toEqual([
      'لا توجد مصادر',
      'مصدر واحد',
      'مصدران',
      '3 مصادر',
      '11 مصدرًا',
      '100 مصدر',
    ]);
  });

  it('picks English one/other', () => {
    expect([0, 1, 2].map((n) => en.sources(n))).toEqual(['0 sources', '1 source', '2 sources']);
  });

  it('follows the numbering system', () => {
    const arab = createStrings('ar', { numberingSystem: 'arab' });
    expect(arab.sources(3)).toBe('٣ مصادر');
    expect(arab.source(12)).toBe('المصدر ١٢');
    expect(arab.fileTooLarge(10_000_000)).toBe('الملف كبير جدًا · الحد ١٠ ميغابايت');
  });

  it('formats file-size limits with a localised unit', () => {
    expect(ar.fileTooLarge(10_000_000)).toBe('الملف كبير جدًا · الحد 10 ميغابايت');
    expect(en.fileTooLarge(10_000_000)).toBe('File too large · max 10 MB');
  });

  it('labels citation markers', () => {
    expect(ar.source(1)).toBe('المصدر 1');
    expect(en.source(1)).toBe('Source 1');
  });

  it('labels the reason a person gave for rejecting, to put before it', () => {
    expect(ar.reasonLabel).toBe('السبب:');
    expect(en.reasonLabel).toBe('Reason:');
  });

  it('names the box where a message is edited', () => {
    expect(ar.editMessage).toBe('تعديل رسالتك');
    expect(en.editMessage).toBe('Edit your message');
  });

  it('lets apps override strings', () => {
    const custom = createStrings('en', { overrides: { send: 'Ask', sources: (n) => `${n} refs` } });
    expect(custom.send).toBe('Ask');
    expect(custom.sources(2)).toBe('2 refs');
    expect(custom.stop).toBe('Stop');
  });
});
