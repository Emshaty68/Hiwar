import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { UIMessage } from 'ai';
import { fixtures, type ScenarioId } from '@/fixtures';
import { fold } from '@/fixtures/fold';
import { isLocale, type Locale } from '@/lib/locales';
import pkg from '@/package.json';
import { toHiwar } from '@/registry/hiwar/adapters/ai-sdk/to-hiwar';
import type { HiwarMessage } from '@/registry/hiwar/core/types';
import { HomePreview } from './home-preview';
import { Code, GITHUB_URL, SiteHeader } from './site-header';
import { externalLinkProps } from './external-link';

const INSTALL = 'npx shadcn@latest add @hiwar/thread @hiwar/composer @hiwar/ai-sdk-adapter';

const copy = {
  ar: {
    meta: { title: 'حوار · مكوّنات React لواجهات المحادثة بالذكاء الاصطناعي', description: 'مكوّنات React لواجهات المحادثة بالذكاء الاصطناعي، بالعربية أولًا.' },
    title: 'حوار',
    tagline: 'مكوّنات React لواجهات المحادثة بالذكاء الاصطناعي، بالعربية أولًا.',
    lead: 'ردود تتدفّق، واستدعاءات أدوات، وطلبات موافقة، ومصادر، ومرفقات، تُقرأ صحيحة بالعربية وبالإنجليزية وبالمزيج بينهما كما تأتي الردود فعلًا. تُثبَّت بأداة shadcn، والشيفرة ملكك.',
    demo: 'جرّب العرض التوضيحي',
    docs: 'ابدأ (بالإنجليزية)',
    installLabel: 'التثبيت',
    installNote: 'بعد إضافة سجلّ حوار إلى components.json، كما يشرح التوثيق.',
    whyTitle: 'لماذا حوار',
    why: [
      ['اتجاه لكل فقرة أثناء التدفّق', 'كل فقرة وقائمة وجدول تأخذ اتجاهها من نصّها، والشيفرة تبقى من اليسار إلى اليمين.'],
      ['تدفّق لا يرتجف', 'الجداول والروابط والإحالات التي لم تكتمل تنتظر حتى تكتمل، فلا يتبدّل شيء أمام القارئ.'],
      ['العربية مدمجة', 'كل تسمية وكل إعلان لقارئ الشاشة بالعربية والإنجليزية، مع ارتفاع سطر يناسب العربية وأرقام لاتينية أو عربية.'],
      ['مُختبَر في الاتجاهين', '891 اختبار وحدة و280 اختبارًا شاملًا، وفحص axe بالعربية والإنجليزية في الوضعين الفاتح والداكن: صفر مخالفات.'],
    ],
    previewTitle: 'المكوّنات نفسها، لا صورة عنها',
    previews: { 'ar-citations': 'ردّ عربي بمصادر مرقّمة', 'en-approval': 'طلب موافقة بالإنجليزية' },
    worksTitle: 'يعمل مع',
    works: 'React 19 وTailwind v4 وshadcn/ui، ومحوّل جاهز لـ AI SDK 7. أي خادم آخر يكفيه أن يحوّل رسائله إلى أنواع حوار البسيطة.',
    footer: 'مرخّص بموجب MIT',
  },
  en: {
    meta: { title: 'Hiwar · Arabic-first React components for AI chat', description: 'An Arabic-first kit of React components for AI chat interfaces.' },
    title: 'Hiwar',
    tagline: 'Arabic-first React components for AI chat interfaces.',
    lead: 'Streaming replies, tool calls, approvals, citations and attachments that read correctly in Arabic, in English, and in the mix of both that real replies are. Installed with the shadcn CLI; the code is yours.',
    demo: 'Try the demo',
    docs: 'Get started',
    installLabel: 'Install',
    installNote: 'After adding the Hiwar registry to components.json, as the docs show.',
    whyTitle: 'Why Hiwar',
    why: [
      ['Direction per block, while it streams', 'Each paragraph, list and table takes its direction from its own text. Code stays left to right.'],
      ['Streaming that holds still', 'Half-arrived tables, links and citations wait until they are whole, so nothing reorders in front of the reader.'],
      ['Arabic built in', 'Every label and screen-reader announcement in Arabic and English, a line height made for Arabic, Latin or Arabic digits.'],
      ['Tested in both directions', '891 unit and 280 end-to-end tests; axe in Arabic and English, light and dark: 0 violations.'],
    ],
    previewTitle: 'The components themselves, not pictures of them',
    previews: { 'ar-citations': 'An Arabic reply with numbered sources', 'en-approval': 'An English approval request' },
    worksTitle: 'Works with',
    works: "React 19, Tailwind v4 and shadcn/ui, with a ready adapter for the AI SDK 7. Any other backend only has to map its messages into Hiwar's small types.",
    footer: 'MIT licensed',
  },
} as const;

/** The two conversations the home page shows, one in each direction. */
const PREVIEWS = ['ar-citations', 'en-approval'] as const satisfies readonly ScenarioId[];

export async function generateMetadata({ params }: PageProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? copy[locale].meta : {};
}

/** A fixture's question and finished reply, as the demo would end up with them (fixtures.stories.tsx does the same). */
async function conversationOf(id: ScenarioId): Promise<HiwarMessage[]> {
  const fixture = fixtures[id];
  const question: UIMessage = { id: `question-${id}`, role: 'user', parts: [{ type: 'text', text: fixture.prompt }] };
  return toHiwar([question, await fold(fixture.chunks)], { status: 'ready' });
}

/** The home page (R3): what Hiwar is, why, two live previews, and the way in. */
export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const text = copy[locale];
  const other: Locale = locale === 'ar' ? 'en' : 'ar';
  const previews = await Promise.all(PREVIEWS.map(async (id) => ({ id, locale: fixtures[id].locale, messages: await conversationOf(id) })));

  return (
    <>
      <SiteHeader locale={locale} otherLocalePath={`/${other}`} />
      <main className="mx-auto flex max-w-6xl flex-col gap-16 px-4 py-12 sm:px-6 sm:py-16">
        <section className="flex max-w-3xl flex-col gap-5">
          <h1 className="text-4xl leading-tight font-bold">{text.title}</h1>
          <p className="text-xl leading-relaxed font-medium">{text.tagline}</p>
          <p className="text-muted-foreground">{text.lead}</p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/${locale}/demo`}
              className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {text.demo}
            </Link>
            <Link
              href="/en/docs"
              hrefLang="en"
              className="rounded-full border border-input px-5 py-2 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {text.docs}
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">{text.installLabel}</h2>
            <Code label={text.installLabel}>{INSTALL}</Code>
            <p className="text-sm text-muted-foreground">{text.installNote}</p>
          </div>
        </section>

        <section aria-labelledby="why" className="flex flex-col gap-6">
          <h2 id="why" className="text-2xl font-semibold">
            {text.whyTitle}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {text.why.map(([title, body]) => (
              <li key={title} className="flex flex-col gap-1 rounded-xl border bg-card p-5">
                <h3 className="font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="preview" className="flex flex-col gap-6">
          <h2 id="preview" className="text-2xl font-semibold">
            {text.previewTitle}
          </h2>
          <div className="grid gap-6 lg:grid-cols-2">
            {previews.map((preview) => (
              <figure key={preview.id} className="flex min-w-0 flex-col gap-3">
                <figcaption className="text-sm font-medium text-muted-foreground">{text.previews[preview.id]}</figcaption>
                <div className="rounded-xl border bg-background p-4 sm:p-6">
                  <HomePreview locale={preview.locale} messages={preview.messages} />
                </div>
              </figure>
            ))}
          </div>
        </section>

        <section aria-labelledby="works" className="flex max-w-3xl flex-col gap-3">
          <h2 id="works" className="text-2xl font-semibold">
            {text.worksTitle}
          </h2>
          <p className="text-muted-foreground">{text.works}</p>
        </section>
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-x-4 gap-y-1 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <span>
            {text.footer} · <span dir="ltr">v{pkg.version}</span>
          </span>
          <a href={`${GITHUB_URL}/blob/main/LICENSE`} {...externalLinkProps(GITHUB_URL)} className="underline underline-offset-4 hover:text-foreground">
            LICENSE
          </a>
          <a href="/r/registry.json" className="underline underline-offset-4 hover:text-foreground">
            registry.json
          </a>
        </div>
      </footer>
    </>
  );
}
