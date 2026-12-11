'use client';

import { Direction } from 'radix-ui';
import { createContext, type ReactNode, use, useMemo } from 'react';
import { createStrings, type HiwarStrings } from '../core/strings';
import type { Dir, Locale, NumberingSystem } from '../core/types';

/**
 * Language settings for every Hiwar component below it (docs/ARCHITECTURE.md §1, §5):
 * the UI locale and direction, the UI strings, and Radix's direction for its primitives.
 * Components set `dir` and `lang` on their own root, so the kit is right even inside a page
 * of the other direction.
 */
export interface HiwarProviderProps {
  locale: Locale;
  /** Direction of the chrome (buttons, labels, layout). Default: `rtl` for Arabic, `ltr` for English. */
  dir?: Dir;
  /** Digits in counts and sizes: `latn` 0–9 (default, D7) or `arab` ٠–٩. */
  numberingSystem?: NumberingSystem;
  /**
   * Your own text for any UI string. Pass a stable object (module-level or memoised):
   * a new object on every render rebuilds the strings and re-renders every message.
   */
  strings?: Partial<HiwarStrings>;
  children: ReactNode;
}

export interface HiwarContextValue {
  locale: Locale;
  dir: Dir;
  /** Digits for numbers a component shows itself, such as a citation's number. */
  numberingSystem: NumberingSystem;
  strings: HiwarStrings;
}

const HiwarContext = createContext<HiwarContextValue | null>(null);

export function HiwarProvider({ locale, dir, numberingSystem = 'latn', strings: overrides, children }: HiwarProviderProps) {
  const resolvedDir = dir ?? (locale === 'ar' ? 'rtl' : 'ltr');
  const strings = useMemo(() => createStrings(locale, { numberingSystem, overrides }), [locale, numberingSystem, overrides]);
  const value = useMemo(
    () => ({ locale, dir: resolvedDir, numberingSystem, strings }),
    [locale, resolvedDir, numberingSystem, strings],
  );

  return (
    <HiwarContext value={value}>
      <Direction.DirectionProvider dir={resolvedDir}>{children}</Direction.DirectionProvider>
    </HiwarContext>
  );
}

/** The locale, direction and strings from the nearest `HiwarProvider`. */
export function useHiwar(): HiwarContextValue {
  const value = use(HiwarContext);
  if (!value) throw new Error('Hiwar components need a <HiwarProvider locale="ar" | "en"> above them.');
  return value;
}
