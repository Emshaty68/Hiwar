import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fixtures, scenarioIds } from '@/fixtures';
import { isLocale } from '@/lib/locales';
import { ChatDemo, type Scenario } from './chat-demo';

const metadataFor = {
  ar: { title: 'حوار · عرض توضيحي', description: 'مكوّنات واجهات المحادثة بالذكاء الاصطناعي، بالعربية أولًا.' },
  en: { title: 'Hiwar · Demo', description: 'An Arabic-first kit of React components for AI chat interfaces.' },
} as const;

export async function generateMetadata({ params }: PageProps<'/[locale]/demo'>): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? metadataFor[locale] : {};
}

/**
 * The demo (T1.7; at /{locale}/demo since R3, live-first since D20): a live Groq conversation with suggestions, and
 * recorded scenarios (D9) for what a model alone can't show. `?scenario=<id>` opens a recorded one with its question in the box.
 * Only each fixture's title, question and language reach the browser; recorded replies stream from /api/chat.
 */
export default async function DemoPage({ params, searchParams }: PageProps<'/[locale]/demo'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const { scenario } = await searchParams;
  const initialScenario = typeof scenario === 'string' && (scenarioIds as readonly string[]).includes(scenario) ? scenario : undefined;

  const scenarios: Scenario[] = scenarioIds.map((id) => {
    const { title, prompt, locale: language } = fixtures[id];
    return { id, title, prompt, locale: language };
  });
  return <ChatDemo locale={locale} scenarios={scenarios} initialScenario={initialScenario} />;
}
