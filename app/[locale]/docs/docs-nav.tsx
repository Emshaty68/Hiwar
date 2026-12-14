'use client';

import { usePathname } from 'next/navigation';
import { docsPages } from './docs-ui';
import { NewTabLink } from '../new-tab-link';

const groups = [
  { title: 'Guides', pages: docsPages.slice(0, 3) },
  { title: 'Components', pages: docsPages.slice(3) },
];

/** The docs' sidebar; the page you are on is marked with aria-current. */
export function DocsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Docs" className="flex flex-col gap-5 text-sm">
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-1">
          <p className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{group.title}</p>
          <ul className="flex flex-col">
            {group.pages.map((page) => {
              const current = pathname === page.href;
              return (
                <li key={page.href}>
                  <NewTabLink
                    href={page.href}
                    aria-current={current ? 'page' : undefined}
                    className="block rounded-md px-2 py-1.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground"
                  >
                    {page.title}
                  </NewTabLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
