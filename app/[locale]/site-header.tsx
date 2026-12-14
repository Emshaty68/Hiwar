import type { Locale } from '@/lib/locales';
import { ThemeSwitch } from './theme-switch';
import { NEW_TAB, NewTabLink } from './new-tab-link';

export const GITHUB_URL = 'https://github.com/Mohamedkhaled68/Hiwar';

const copy = {
  ar: { home: 'حوار', nav: 'الموقع', demo: 'العرض التوضيحي', docs: 'التوثيق', storybook: 'Storybook', other: { locale: 'en', name: 'English' } },
  en: { home: 'Hiwar', nav: 'Site', demo: 'Demo', docs: 'Docs', storybook: 'Storybook', other: { locale: 'ar', name: 'العربية' } },
} as const;

const linkClass =
  'rounded-full px-3 py-1 text-[13px] leading-5 font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50';

/**
 * The header of the home page and the docs (R3). The demo keeps its own header, with the scenario
 * picker. `otherLocalePath` is where the language link goes; leave it out on a page that exists in
 * one language only (the docs are English for now, D19).
 */
export function SiteHeader({ locale, otherLocalePath }: { locale: Locale; otherLocalePath?: string }) {
  const text = copy[locale];
  return (
    <header className="border-b bg-card pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <NewTabLink href={`/${locale}`} className="rounded-sm text-base leading-6 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          {text.home}
        </NewTabLink>
        <nav aria-label={text.nav} className="flex flex-wrap items-center gap-1">
          <NewTabLink href={`/${locale}/demo`} className={linkClass}>
            {text.demo}
          </NewTabLink>
          <NewTabLink href="/en/docs" hrefLang="en" className={linkClass}>
            {text.docs}
          </NewTabLink>
          {/* Storybook is static files in public/, not a Next.js page, so a plain link. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- not a page: Link would try a client-side route */}
          <a href="/storybook/index.html" {...NEW_TAB} className={linkClass}>
            {text.storybook}
          </a>
          <a href={GITHUB_URL} {...NEW_TAB} className={linkClass}>
            GitHub
          </a>
          {otherLocalePath && (
            <NewTabLink
              href={otherLocalePath}
              hrefLang={text.other.locale}
              lang={text.other.locale}
              className="rounded-full border border-input px-3 py-1 text-[13px] leading-5 font-medium outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {text.other.name}
            </NewTabLink>
          )}
          <ThemeSwitch locale={locale} />
        </nav>
      </div>
    </header>
  );
}

/** A block of code: always left to right (D14), scrollable by keyboard when it is wider than the page. */
export function Code({ children, label }: { children: string; label?: string }) {
  return (
    <pre
      dir="ltr"
      tabIndex={0}
      aria-label={label}
      className="overflow-x-auto rounded-lg border bg-muted p-4 font-mono text-[13px] leading-6 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <code>{children}</code>
    </pre>
  );
}
