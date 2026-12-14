import Link from 'next/link';
import type { ComponentProps } from 'react';

/** Every link on the site opens a new tab, so the page the visitor is on stays open. */
export const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** next/link with NEW_TAB. A plain <a> spreads NEW_TAB itself. */
export function NewTabLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} {...NEW_TAB} />;
}
