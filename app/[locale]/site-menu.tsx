'use client';

import { MenuIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { externalLinkProps } from './external-link';

/** `file`: not a Next.js page (static files, another site), so a plain <a>. */
export type SiteLink = { href: string; label: string; hrefLang?: string; file?: boolean };

export function SiteNavLink({ link, className, onClick }: { link: SiteLink; className: string; onClick?: () => void }) {
  const { href, label, hrefLang, file } = link;
  return file ? (
    <a href={href} {...externalLinkProps(href)} className={className} onClick={onClick}>
      {label}
    </a>
  ) : (
    <Link href={href} hrefLang={hrefLang} className={className} onClick={onClick}>
      {label}
    </Link>
  );
}

/**
 * The header's links on a phone: a button that opens them as a list under the header. It closes on
 * Escape, on a tap outside, when focus leaves it, on picking a link and on changing page.
 */
export function SiteMenu({ links, label }: { links: SiteLink[]; label: string }) {
  const pathname = usePathname();
  // Open on one page only, so going back or forward closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const close = () => setOpenOn(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenOn(null);
      button.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenOn(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const Icon = open ? XIcon : MenuIcon;

  return (
    <div
      ref={root}
      className="sm:hidden"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpenOn(open ? null : pathname)}
        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-input outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Icon aria-hidden className="size-4" />
      </button>
      {/* Under the header, which is the positioned box it spans. */}
      <ul
        id={listId}
        hidden={!open}
        className="absolute inset-x-0 top-full z-30 border-b bg-card py-2 pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(0.5rem,env(safe-area-inset-left))] shadow-md"
      >
        {links.map((link) => (
          <li key={link.href}>
            <SiteNavLink
              link={link}
              onClick={close}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
