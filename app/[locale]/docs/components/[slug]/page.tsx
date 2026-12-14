import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Code } from '../../../site-header';
import { A, C, DocTitle, H2, List, NextPage, P, PropsTable } from '../../docs-ui';
import { type ComponentSlug, componentDocs } from './content';

// Only the components in content.tsx have a page.
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(componentDocs).map((slug) => ({ slug }));
}

function docFor(slug: string) {
  return slug in componentDocs ? componentDocs[slug as ComponentSlug] : undefined;
}

export async function generateMetadata({ params }: PageProps<'/[locale]/docs/components/[slug]'>): Promise<Metadata> {
  const doc = docFor((await params).slug);
  return doc ? { title: `${doc.title} · Hiwar docs`, description: doc.lead } : {};
}

/** One component's page (R3): what it does, how to install and use it, its props, and accessibility notes. */
export default async function ComponentPage({ params }: PageProps<'/[locale]/docs/components/[slug]'>) {
  const { slug } = await params;
  const doc = docFor(slug);
  if (!doc) notFound();
  const name = doc.importPath.split('/').pop();

  return (
    <>
      <DocTitle lead={doc.lead}>{doc.title}</DocTitle>

      <H2 id="install">Install</H2>
      <Code>{`npx shadcn@latest add @hiwar/${doc.item}`}</Code>
      <P>
        It brings the items and packages it needs. Import it from <C>{doc.importPath}</C>.
      </P>

      <H2 id="usage">Usage</H2>
      <Code>{doc.usage}</Code>

      <H2 id="props">Props</H2>
      <PropsTable props={doc.props} />

      <H2 id="notes">Notes</H2>
      <List>
        {doc.notes.map((note, index) => (
          <li key={index}>{note}</li>
        ))}
      </List>
      <P>
        See it in <A href={`/storybook/index.html?path=/story/${doc.story}`}>Storybook</A>, in Arabic and English, light and dark, or in the{' '}
        <A href="/en/demo">demo</A>. The source is <C>{`registry/hiwar/ui/${name}.tsx`}</C> in the repository.
      </P>

      <NextPage current={`/en/docs/components/${slug}`} />
    </>
  );
}
