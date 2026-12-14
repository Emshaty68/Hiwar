import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { dirFor, isLocale, locales } from '@/lib/locales';
import { fontVariables } from '../fonts';
import '../globals.css';
import { THEME_SCRIPT } from './theme';
import { ThemeKeeper } from './theme-keeper';

export const metadata: Metadata = {
  title: 'Hiwar · حوار',
  description: 'An Arabic-first kit of React components for AI chat interfaces.',
};

// viewport-fit=cover lets the page reach the screen's edges so env(safe-area-inset-*) has values to
// pad with; resizes-content makes the layout viewport shrink when a phone's keyboard opens, so the
// message box stays above the keys (T4.3).
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

// Only /ar and /en exist; any other first segment is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function RootLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    // suppressHydrationWarning: the script below adds the `dark` class to <html> before React runs.
    <html lang={locale} dir={dirFor(locale)} className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <ThemeKeeper />
        {children}
      </body>
    </html>
  );
}
