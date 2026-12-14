/** Links within the site stay in the tab; only links that leave it open a new one. */
const SITE_ORIGIN = 'https://hiwar-mu.vercel.app';

/** Spread on a plain <a>: nothing for a page or file of this site, a new tab for anywhere else. */
export function externalLinkProps(href: string) {
  return new URL(href, SITE_ORIGIN).origin === SITE_ORIGIN ? {} : ({ target: '_blank', rel: 'noopener noreferrer' } as const);
}
