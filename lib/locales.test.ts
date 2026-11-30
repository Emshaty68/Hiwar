import { describe, expect, it } from 'vitest';
import { dirFor, isLocale } from './locales';
import { cn } from './utils';

describe('locales', () => {
  it('maps Arabic to rtl and English to ltr', () => {
    expect(dirFor('ar')).toBe('rtl');
    expect(dirFor('en')).toBe('ltr');
  });

  it('accepts only the supported locales', () => {
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('en')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isLocale('AR')).toBe(false);
  });
});

describe('cn', () => {
  it('lets a later Tailwind class override an earlier one', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
  });

  it('keeps logical-direction classes that do not conflict', () => {
    expect(cn('ms-2', 'pe-4', false && 'hidden')).toBe('ms-2 pe-4');
  });
});
