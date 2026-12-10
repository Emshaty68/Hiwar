'use client';

import { ImageOffIcon } from 'lucide-react';
import { type ComponentProps, useMemo, useRef, useState } from 'react';
import {
  type Components,
  defaultRehypePlugins,
  type LinkSafetyConfig,
  type LinkSafetyModalProps,
  Streamdown,
  type StreamdownTranslations,
} from 'streamdown';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { HiwarStrings } from '../core/strings';
import { holdBack } from './hold-back';
import { rehypeDir } from './rehype-dir';

/**
 * Renders assistant markdown with Streamdown, set up for Arabic and English
 * (docs/spikes/streamdown.md, conditions A1, A2, A4, A5; D14).
 */
export interface MarkdownProps {
  /** The markdown to render. May be partial while `streaming`. */
  children: string;
  /** UI strings, from `createStrings(locale)`. */
  strings: HiwarStrings;
  /** True while the reply is still arriving: unfinished markdown is repaired and copy buttons wait. */
  streaming?: boolean;
  /** Links to these hosts (and their subdomains) open without the confirmation dialog. Same-origin links always do. */
  trustedLinkHosts?: readonly string[];
  className?: string;
}

type StreamdownProps = ComponentProps<typeof Streamdown>;

// Module-level so its identity never changes: Streamdown re-renders every block when it does.
// Streamdown's defaults (raw HTML, sanitize, harden) stay first; ours runs on the sanitized tree.
const rehypePlugins: NonNullable<StreamdownProps['rehypePlugins']> = [...Object.values(defaultRehypePlugins), rehypeDir];

// As in the approved design: copy on code blocks; no download, no table toolbar.
const controls: StreamdownProps['controls'] = { code: { copy: true, download: false }, table: false };

// Whole code blocks are LTR, header included (D14). rehypeDir's dir="ltr" reaches the container
// today; this keeps it so if Streamdown's rendering path changes (e.g. highlighting in T2.1).
// Tables need no CSS: rehypeDir gives each table one direction and isolates cell text (A2).
const markdownClassName = '[&_[data-streamdown=code-block]]:[direction:ltr]';

const NO_HOSTS: readonly string[] = [];

export function Markdown({ children, strings, streaming = false, trustedLinkHosts = NO_HOSTS, className }: MarkdownProps) {
  const hostsKey = trustedLinkHosts.join('\n');

  const linkSafety = useMemo<LinkSafetyConfig>(() => {
    const hosts = hostsKey ? hostsKey.split('\n') : [];
    return {
      enabled: true,
      onLinkCheck: (url) => isTrustedLink(url, hosts),
      renderModal: (props) => <ExternalLinkDialog {...props} strings={strings} />,
    };
  }, [strings, hostsKey]);

  const components = useMemo<Components>(
    () => ({
      // Never renders <img>: a remote image (or tracking pixel) is never requested (A4).
      img: function MarkdownImage({ alt }) {
        return <BlockedImage alt={alt} label={strings.imageBlocked} />;
      },
    }),
    [strings],
  );

  const translations = useMemo(() => toStreamdownTranslations(strings), [strings]);

  return (
    <Streamdown
      // Streaming mode even for finished replies: static mode adds its own `dir` to table cells (A2).
      mode="streaming"
      dir="auto"
      isAnimating={streaming}
      parseIncompleteMarkdown={streaming}
      rehypePlugins={rehypePlugins}
      components={components}
      controls={controls}
      linkSafety={linkSafety}
      translations={translations}
      className={cn(markdownClassName, className)}
    >
      {/* remend repairs most unfinished markdown; holdBack hides what it leaves as typed. */}
      {streaming ? holdBack(children) : children}
    </Streamdown>
  );
}

/** Same-origin links, and links to a trusted host or one of its subdomains. Only http(s). */
export function isTrustedLink(
  url: string,
  trustedHosts: readonly string[],
  origin: string | undefined = typeof window === 'undefined' ? undefined : window.location.origin,
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url, origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (origin !== undefined && parsed.origin === origin) return true;
  const host = parsed.hostname.toLowerCase();
  return trustedHosts.some((entry) => {
    const trusted = entry.trim().toLowerCase().replace(/^\.+/, '');
    return trusted !== '' && (host === trusted || host.endsWith(`.${trusted}`));
  });
}

/**
 * The Streamdown strings that can show with this setup: the code copy button's label and its
 * "copied" announcement. Streamdown's link modal and image fallback carry the others, and both
 * are replaced by ours, which take their text from `strings` directly.
 */
function toStreamdownTranslations(strings: HiwarStrings): Partial<StreamdownTranslations> {
  return { copyCode: strings.copyCode, copied: strings.copied };
}

function BlockedImage({ alt, label }: { alt?: string; label: string }) {
  return (
    <span
      data-hiwar="image-blocked"
      className="inline-flex max-w-full items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 align-middle text-xs text-muted-foreground"
    >
      <ImageOffIcon aria-hidden className="size-3.5 shrink-0" />
      <span>
        {label}
        {alt ? (
          <>
            : <bdi>{alt}</bdi>
          </>
        ) : null}
      </span>
    </span>
  );
}

/** Replaces Streamdown's modal, which has no dialog role and English-only text (A5). */
function ExternalLinkDialog({ url, isOpen, onClose, onConfirm, strings }: LinkSafetyModalProps & { strings: HiwarStrings }) {
  const [copied, setCopied] = useState(false);
  // Radix gives focus back to a DialogTrigger on close, but Streamdown's link button opens this
  // dialog, not a trigger, so focus would fall to <body>. Remember what had focus and return it.
  const returnFocusTo = useRef<HTMLElement | null>(null);

  const close = () => {
    setCopied(false);
    onClose();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard can be unavailable (permissions, insecure context); the URL stays visible to copy by hand.
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (open ? undefined : close())}>
      <DialogContent
        showCloseButton={false}
        data-hiwar="external-link-dialog"
        // Runs before focus moves into the dialog, so this is still the link button.
        onOpenAutoFocus={() => {
          returnFocusTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = returnFocusTo.current;
          returnFocusTo.current = null;
          if (target?.isConnected) target.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{strings.openExternalLink}</DialogTitle>
          <DialogDescription>{strings.externalLinkWarning}</DialogDescription>
        </DialogHeader>
        <p dir="ltr" className="rounded-md bg-muted p-2 font-mono text-xs break-all">
          {url}
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{strings.cancel}</Button>
          </DialogClose>
          <Button variant="outline" onClick={copy}>
            {copied ? strings.copied : strings.copyLink}
          </Button>
          <Button
            onClick={() => {
              onConfirm();
              close();
            }}
          >
            {strings.openLink}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
