import type { Locale, NumberingSystem } from './types';

/**
 * Locale-aware formatting through Intl (docs/ARCHITECTURE.md §5, D7).
 *
 * Digits: always set the numbering system explicitly. Plain `ar` gives Latin digits in
 * Node 26 / ICU 78, but `ar-EG` and `ar-SA` give Arabic-Indic (١٬٢٣٤), so leaving it to
 * the runtime makes output depend on region and engine. Default is `latn` (D7);
 * `HiwarProvider` (T1.5) passes the user's choice through `numberingSystem`.
 */

export interface FormatOptions {
  numberingSystem?: NumberingSystem;
}

/** BCP 47 tag with the numbering system pinned, e.g. `ar-u-nu-latn`. */
export function localeTag(locale: Locale, numberingSystem: NumberingSystem = 'latn'): string {
  return `${locale}-u-nu-${numberingSystem}`;
}

export function formatNumber(
  locale: Locale,
  value: number,
  options: FormatOptions & Intl.NumberFormatOptions = {},
): string {
  const { numberingSystem, ...intl } = options;
  return new Intl.NumberFormat(localeTag(locale, numberingSystem), intl).format(value);
}

const SIZE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

/**
 * File sizes with a localised unit, never a raw "MB" inside Arabic text: a Latin unit after
 * Arabic letters reorders ("الحد 10 MB" renders as "MB 10"; DECISIONS.md, bidi rule).
 * Decimal units (1 kB = 1000 bytes), matching the unit names.
 * Arabic uses long names: the short forms are obscure abbreviations ("م.ب" for MB).
 * English uses short names except for bytes, where short is "512 byte".
 */
export function formatFileSize(locale: Locale, bytes: number, options: FormatOptions = {}): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    throw new RangeError(`formatFileSize: expected a non-negative number of bytes, got ${bytes}`);
  }
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < SIZE_UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  const unitDisplay = locale === 'ar' || unit === 0 ? 'long' : 'short';
  return formatNumber(locale, value, {
    numberingSystem: options.numberingSystem,
    style: 'unit',
    unit: SIZE_UNITS[unit],
    unitDisplay,
    maximumFractionDigits: unit === 0 ? 0 : 1,
  });
}

/**
 * CLDR plural category. Arabic has six: zero, one, two, few, many, other;
 * English has two: one, other. Used by core/strings.ts to pick the right form.
 */
export function pluralCategory(locale: Locale, count: number): Intl.LDMLPluralRule {
  return new Intl.PluralRules(locale).select(count);
}

/**
 * A time of day, hours and minutes in the viewer's time zone: "2:14 PM" / "2:14 م" (Latin digits
 * unless asked, D7). Takes the ISO 8601 text that `Approval.decidedAt` holds, or a Date. A value that
 * isn't a time gives '' rather than throwing, so a bad timestamp can't break a render.
 *
 * `timeZone` is for tests and for apps that show another zone. Without it a server render and the
 * browser can differ: render a restored history's times on the client.
 */
export function formatTime(
  locale: Locale,
  value: string | Date,
  options: FormatOptions & { timeZone?: string } = {},
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const { numberingSystem, timeZone } = options;
  return new Intl.DateTimeFormat(localeTag(locale, numberingSystem), { hour: 'numeric', minute: '2-digit', timeZone }).format(date);
}
