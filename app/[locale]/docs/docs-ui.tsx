import type { ReactNode } from 'react';
import { externalLinkProps } from '../external-link';

/** The docs' pages and their order (R3). The sidebar and the "Next" links read it. */
export const docsPages = [
  { href: '/en/docs', title: 'Getting started' },
  { href: '/en/docs/direction', title: 'Direction and languages' },
  { href: '/en/docs/ai-sdk', title: 'AI SDK and other backends' },
  { href: '/en/docs/components/thread', title: 'Thread' },
  { href: '/en/docs/components/composer', title: 'Composer' },
  { href: '/en/docs/components/hiwar-provider', title: 'HiwarProvider' },
  { href: '/en/docs/components/message', title: 'Message' },
  { href: '/en/docs/components/markdown', title: 'Markdown' },
] as const;

export function DocTitle({ children, lead }: { children: ReactNode; lead: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl leading-tight font-bold">{children}</h1>
      <p className="text-lg text-muted-foreground">{lead}</p>
    </div>
  );
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-6 scroll-mt-6 text-xl font-semibold">
      {children}
    </h2>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="max-w-[72ch]">{children}</p>;
}

/** Inline code, kept left to right. */
export function C({ children }: { children: ReactNode }) {
  return (
    <code dir="ltr" className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">
      {children}
    </code>
  );
}

export function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} {...externalLinkProps(href)} className="font-medium text-primary underline underline-offset-4 hover:no-underline">
      {children}
    </a>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="flex max-w-[72ch] list-disc flex-col gap-1.5 ps-6">{children}</ul>;
}

export type Prop = readonly [name: string, type: string, defaultValue: string, description: ReactNode];

/** A component's props: name, type, default and what it does. */
export function PropsTable({ props }: { props: readonly Prop[] }) {
  return (
    <div tabIndex={0} role="region" aria-label="Props" className="overflow-x-auto rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <table className="w-full text-start text-sm">
        <thead className="bg-muted">
          <tr>
            <th scope="col" className="px-3 py-2 text-start font-semibold">Prop</th>
            <th scope="col" className="px-3 py-2 text-start font-semibold">Type</th>
            <th scope="col" className="px-3 py-2 text-start font-semibold">Default</th>
            <th scope="col" className="px-3 py-2 text-start font-semibold">Description</th>
          </tr>
        </thead>
        <tbody>
          {props.map(([name, type, defaultValue, description]) => (
            <tr key={name} className="border-t align-top">
              <td className="px-3 py-2 font-mono text-[13px] whitespace-nowrap">{name}</td>
              <td className="px-3 py-2 font-mono text-[13px]">{type}</td>
              <td className="px-3 py-2 font-mono text-[13px] whitespace-nowrap">{defaultValue}</td>
              <td className="min-w-64 px-3 py-2">{description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "Next: …" at the bottom of a page, in the sidebar's order. */
export function NextPage({ current }: { current: string }) {
  const index = docsPages.findIndex((page) => page.href === current);
  const next = docsPages[index + 1];
  if (!next) return null;
  return (
    <p className="mt-10 border-t pt-6">
      Next: <A href={next.href}>{next.title}</A>
    </p>
  );
}
