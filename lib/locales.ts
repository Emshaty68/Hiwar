/**
 * Demo-app locale routing. The kit's own strings and formatting live in
 * `registry/hiwar/core` (T1.1); this file only decides `<html lang dir>` for the demo.
 */
export const locales = ['ar', 'en'] as const;

export type Locale = (typeof locales)[number];

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function dirFor(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}
