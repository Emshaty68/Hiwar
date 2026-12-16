import type { Metadata } from 'next';
import { Noto_Sans_Arabic } from 'next/font/google';
import { LOCALE } from '@/lib/config';
import './globals.css';

const font = Noto_Sans_Arabic({ variable: '--font-sans', subsets: ['arabic', 'latin'] });

export const metadata: Metadata = {
  title: 'Hiwar + Groq',
  description: 'A small chat built with Hiwar components and a Groq model.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang={LOCALE} dir={LOCALE === 'ar' ? 'rtl' : 'ltr'} className={`${font.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
