import { notFound } from 'next/navigation';
import { SiteHeader } from '../site-header';
import { DocsNav } from './docs-nav';

/**
 * The docs (R3, D19): English only for now. /ar/docs/* redirects here (next.config.ts), so an
 * Arabic page never shows; Arabic docs are backlog item 4.
 */
export default async function DocsLayout({ children, params }: LayoutProps<'/[locale]/docs'>) {
  const { locale } = await params;
  if (locale !== 'en') notFound();

  return (
    <>
      <SiteHeader locale="en" />
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 md:flex-row md:gap-12 md:py-12">
        <aside className="shrink-0 md:w-52">
          <DocsNav />
        </aside>
        <main className="flex min-w-0 flex-1 flex-col gap-4">{children}</main>
      </div>
    </>
  );
}
