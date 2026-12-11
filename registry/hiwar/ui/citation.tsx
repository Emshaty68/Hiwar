'use client';

import { BookOpenIcon } from 'lucide-react';
import { Popover } from 'radix-ui';
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { cn } from '@/lib/utils';
import { detectDirection } from '../core/direction';
import { formatNumber } from '../core/format';
import type { HiwarSourcePart } from '../core/types';
import { useHiwar } from './hiwar-provider';

/**
 * Citations (T2.3; DESIGN.md, CitationMarker and CitationPreview): the `[n]` marker in a reply,
 * the preview of its source, and the list of a reply's sources under it.
 */

/** A pointer has to rest this long on a marker to open it, so passing over one doesn't flash it. */
export const OPEN_DELAY_MS = 150;
/** Time to move the pointer from a marker onto its preview before the preview closes (WCAG 1.4.13). */
export const CLOSE_DELAY_MS = 200;

/** The Figma CitationMarker: the number in a pill, accent/soft, accent/default while open. */
const pill =
  'inline-flex items-center rounded-sm px-2 text-[11px] leading-[18px] font-semibold bg-accent text-accent-foreground';

export interface CitationMarkerProps {
  source: HiwarSourcePart;
  className?: string;
}

/**
 * A source's number in the text: a button that opens the source's preview on hover, on focus
 * and when pressed. Pressing it (click, tap, Enter, Space) also moves focus into the preview, to
 * its link. Escape closes the preview and leaves focus on the marker; so do the pointer and focus
 * leaving both the marker and the preview. Touch has no hover: a tap opens it, a tap outside closes it.
 */
export function CitationMarker({ source, className }: CitationMarkerProps) {
  const { locale, dir, numberingSystem, strings } = useHiwar();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // Set by Escape and by pressing outside; cleared by the next hover, focus or press.
  const [dismissed, setDismissed] = useState(false);
  const open = !dismissed && (hovered || focused);

  const markerRef = useRef<HTMLButtonElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const focusPreviewOnOpen = useRef(false);
  const titleId = useId();

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const isInside = (node: EventTarget | null) =>
    node instanceof Node && Boolean(markerRef.current?.contains(node) || previewRef.current?.contains(node));

  // Also forgets focus: only a new focus opens the preview again. Escape leaves focus on the marker,
  // and a press outside that doesn't move focus removes the preview with focus still inside it,
  // which fires no blur.
  const dismiss = () => {
    clearTimeout(hoverTimer.current);
    setHovered(false);
    setFocused(false);
    setDismissed(true);
  };

  const onPointerEnterMarker = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    clearTimeout(hoverTimer.current);
    if (hovered) return;
    hoverTimer.current = setTimeout(() => {
      setDismissed(false);
      setHovered(true);
    }, OPEN_DELAY_MS);
  };
  const onPointerEnterPreview = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') clearTimeout(hoverTimer.current);
  };
  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHovered(false), CLOSE_DELAY_MS);
  };

  const onFocus = (event: FocusEvent) => {
    if (!isInside(event.relatedTarget)) setDismissed(false);
    setFocused(true);
  };
  const onBlur = (event: FocusEvent) => {
    if (!isInside(event.relatedTarget)) setFocused(false);
  };

  const onPress = (event: MouseEvent) => {
    event.preventDefault(); // Radix's trigger would toggle: a press only ever opens.
    setDismissed(false);
    const preview = previewRef.current;
    if (preview) {
      (tabbablesIn(preview)[0] ?? markerRef.current)?.focus();
    } else {
      // The preview takes focus once it has mounted (onOpenAutoFocus). Safari doesn't focus a button
      // on click, and after Escape the marker already has focus, so focus() fires no event: say so.
      focusPreviewOnOpen.current = true;
      markerRef.current?.focus();
      setFocused(true);
    }
  };

  // The preview is portalled to the end of the page. Tab order continues as if it sat right after
  // the marker: Shift+Tab from its first link goes back to the marker, Tab from its last link to
  // whatever follows the marker.
  const onPreviewKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
    const tabbables = tabbablesIn(previewRef.current);
    const edge = event.shiftKey ? tabbables[0] : tabbables.at(-1);
    if (!edge || document.activeElement !== edge) return;
    event.preventDefault();
    const marker = markerRef.current;
    if (event.shiftKey) marker?.focus();
    else (nextTabbable(marker, previewRef.current) ?? marker)?.focus();
  };

  return (
    <Popover.Root open={open} onOpenChange={(next) => (next ? undefined : dismiss())}>
      <Popover.Trigger asChild>
        <button
          ref={markerRef}
          type="button"
          data-hiwar="citation"
          aria-label={strings.source(source.index)}
          className={cn(
            pill,
            'mx-0.5 cursor-pointer align-baseline outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            'data-[state=open]:bg-primary data-[state=open]:text-primary-foreground',
            className,
          )}
          onClick={onPress}
          onPointerEnter={onPointerEnterMarker}
          onPointerLeave={onPointerLeave}
          onFocus={onFocus}
          onBlur={onBlur}
        >
          {formatNumber(locale, source.index, { numberingSystem })}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={previewRef}
          data-hiwar="citation-preview"
          aria-labelledby={titleId}
          // The kit's direction and language, not the page's: the preview is portalled to <body>.
          dir={dir}
          lang={locale}
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={16}
          // Hidden while its marker is scrolled out of view.
          hideWhenDetached
          className="z-50 outline-none"
          onOpenAutoFocus={(event) => {
            event.preventDefault(); // opening on hover or focus must not move focus
            if (focusPreviewOnOpen.current) {
              focusPreviewOnOpen.current = false;
              tabbablesIn(previewRef.current)[0]?.focus();
            }
          }}
          // Radix would focus the marker on close, even when focus is elsewhere (closing on hover).
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={() => {
            if (previewRef.current?.contains(document.activeElement)) markerRef.current?.focus();
          }}
          onPointerEnter={onPointerEnterPreview}
          onPointerLeave={onPointerLeave}
          onFocus={onFocus}
          onBlur={onBlur}
          onKeyDown={onPreviewKeyDown}
        >
          <CitationPreview source={source} titleId={titleId} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export interface CitationPreviewProps {
  source: HiwarSourcePart;
  /** Id for the title, which names the popover. */
  titleId?: string;
  className?: string;
}

/**
 * The Figma CitationPreview: the source's title, the quoted passage, and a link to the source with
 * its address beside it, so the destination is visible before it opens. Each text takes its own
 * direction; the card follows the UI's.
 */
export function CitationPreview({ source, titleId, className }: CitationPreviewProps) {
  const { dir, strings } = useHiwar();
  const href = safeHref(source.url);
  const snippetDir = source.snippet ? detectDirection(source.snippet, dir) : dir;

  return (
    <div
      data-hiwar="citation-card"
      className={cn(
        'flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl border bg-card p-4 text-card-foreground shadow-[0_6px_10px_rgb(26_20_13/0.1)]',
        className,
      )}
    >
      <p className="flex items-start gap-2 text-[13px] leading-5 font-semibold">
        <BookOpenIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
        <span id={titleId} className="line-clamp-2 min-w-0">
          <bdi>{source.title}</bdi>
          {source.locator && (
            <>
              {' · '}
              <bdi>{source.locator}</bdi>
            </>
          )}
        </span>
      </p>
      {source.snippet && (
        <p dir={snippetDir} className="text-[13px] leading-[22px] text-muted-foreground">
          {snippetDir === 'rtl' ? `«${source.snippet}»` : `“${source.snippet}”`}
        </p>
      )}
      {href && (
        <p className="flex items-center justify-between gap-2">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-sm text-[13px] leading-5 font-medium text-accent-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {strings.openSource}
          </a>
          <span dir="ltr" className="min-w-0 truncate text-xs text-muted-foreground">
            {displayUrl(href)}
          </span>
        </p>
      )}
    </div>
  );
}

export interface SourceListProps {
  sources: readonly HiwarSourcePart[];
  className?: string;
}

/**
 * A reply's sources, under it: the Figma's "sources" chip, which shows and hides the list. Each
 * source is its number, its title (a link, when it has a web address) and the address's host.
 */
export function SourceList({ sources, className }: SourceListProps) {
  const { locale, numberingSystem, strings } = useHiwar();
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (sources.length === 0) return null;

  return (
    <div data-hiwar="sources" className={cn('flex flex-col gap-3', className)}>
      <div className="flex justify-end">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-2xl border border-input px-2 py-1 text-xs font-medium text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <BookOpenIcon aria-hidden className="size-3.5 shrink-0" />
          {strings.sources(sources.length)}
        </button>
      </div>
      {open && (
        <ol id={listId} className="flex flex-col gap-2">
          {sources.map((source) => {
            const href = safeHref(source.url);
            return (
              <li key={source.index} className="flex items-start gap-2 text-[13px] leading-5">
                <span className={cn(pill, 'mt-px shrink-0')}>{formatNumber(locale, source.index, { numberingSystem })}</span>
                <span className="min-w-0 wrap-anywhere">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-sm font-medium text-accent-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <bdi>{source.title}</bdi>
                    </a>
                  ) : (
                    <bdi className="font-medium">{source.title}</bdi>
                  )}
                  {href && (
                    <span className="text-muted-foreground">
                      {' · '}
                      <bdi dir="ltr">{new URL(href).hostname.replace(/^www\./, '')}</bdi>
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** The URL if it is http(s): sources are opened directly, so nothing else is ever a link. */
export function safeHref(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

/** Host, path and fragment, as people read an address: `react.dev/reference/react/useEffect`. */
export function displayUrl(href: string): string {
  const url = new URL(href);
  const path = url.pathname === '/' ? '' : url.pathname.replace(/\/$/, '');
  const text = `${url.hostname.replace(/^www\./, '')}${path}${url.hash}`;
  try {
    return decodeURI(text); // Arabic paths read as Arabic, not as %D8%A7…
  } catch {
    return text;
  }
}

const TABBABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [contenteditable=""], [contenteditable="true"], [tabindex]';

function tabbablesIn(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter(isTabbable);
}

function isTabbable(element: HTMLElement): boolean {
  return element.tabIndex >= 0 && !element.closest('[hidden], [inert]') && (element.checkVisibility?.() ?? true);
}

/** The element Tab moves to after `from`, ignoring `skip` (the portalled preview). */
function nextTabbable(from: HTMLElement | null, skip: HTMLElement | null): HTMLElement | null {
  if (!from) return null;
  const all = [...document.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (element) => !skip?.contains(element) && isTabbable(element),
  );
  return all.find((element) => from.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) ?? null;
}
