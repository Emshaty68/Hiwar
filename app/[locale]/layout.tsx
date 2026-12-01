import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { dirFor, isLocale, locales } from '@/lib/locales';
import { fontVariables } from '../fonts';
import '../globals.css';

export const metadata: Metadata = {
  title: 'Hiwar · حوار',
  description: 'An Arabic-first kit of React components for AI chat interfaces.',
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
    <html lang={locale} dir={dirFor(locale)} className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
