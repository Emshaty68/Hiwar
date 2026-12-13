'use client';

import { MoonIcon, SunIcon } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import type { Locale } from '@/lib/locales';
import { THEME_KEY } from './theme';

const label = { ar: 'الوضع الداكن', en: 'Dark theme' } as const;

/** The page's theme is the `dark` class on <html>: set before paint by the script in the layout. */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // With no saved choice the page follows the OS, also while it is open.
  const media = matchMedia('(prefers-color-scheme: dark)');
  const follow = () => {
    if (!readSaved()) document.documentElement.classList.toggle('dark', media.matches);
  };
  media.addEventListener('change', follow);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', follow);
  };
}

function readSaved(): string | null {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

const isDark = () => document.documentElement.classList.contains('dark');

/**
 * A button that switches the demo between light and dark and remembers the choice (T5.3). It is a
 * toggle button: one name that does not change, with aria-pressed for the state.
 */
export function ThemeSwitch({ locale }: { locale: Locale }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const Icon = dark ? MoonIcon : SunIcon;

  return (
    <button
      type="button"
      aria-pressed={dark}
      aria-label={label[locale]}
      onClick={() => {
        const next = !isDark();
        document.documentElement.classList.toggle('dark', next);
        try {
          localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
        } catch {
          // Storage can be blocked; the choice then lasts until the page is closed.
        }
      }}
      className="flex size-8 shrink-0 items-center justify-center rounded-full border border-input outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}
