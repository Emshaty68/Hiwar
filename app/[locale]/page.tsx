import { notFound } from 'next/navigation';
import { isLocale } from '@/lib/locales';

const copy = {
  ar: { title: 'حوار', body: 'مكوّنات واجهات المحادثة بالذكاء الاصطناعي، بالعربية أولًا.' },
  en: { title: 'Hiwar', body: 'An Arabic-first kit of React components for AI chat interfaces.' },
} as const;

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = copy[locale];

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-semibold">{t.title}</h1>
      <p className="mt-3 text-start">{t.body}</p>
    </main>
  );
}
