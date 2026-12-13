'use client';

import { CheckIcon, CopyIcon, ImageOffIcon, type LucideIcon } from 'lucide-react';
import { type ComponentProps, createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  type Components,
  defaultRehypePlugins,
  type ExtraProps,
  type IconMap,
  type LinkSafetyConfig,
  type LinkSafetyModalProps,
  type PluginConfig,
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
import type { HiwarSourcePart } from '../core/types';
import { CitationMarker } from './citation';
import { holdBack } from './hold-back';
import { CITATION_TAG, rehypeCitations } from './rehype-citations';
import { BLOCKED_LINK_TAG, rehypeBlockedLinks } from './rehype-blocked-links';
import { rehypeDir } from './rehype-dir';

/**
 * Renders assistant markdown with Streamdown, set up for Arabic and English
 * (docs/spikes/streamdown.md, conditions A1–A5; D14).
 */
export interface MarkdownProps {
  /** The markdown to render. May be partial while `streaming`. */
  children: string;
  /** UI strings, from `createStrings(locale)`. */
  strings: HiwarStrings;
  /** True while the reply is still arriving: unfinished markdown is repaired and copy buttons wait. */
  streaming?: boolean;
  /**
   * The message's sources: each `[n]` in the text whose source n is here becomes a
   * `CitationMarker` (T2.3). The markers need a `HiwarProvider` above them.
   */
  sources?: readonly HiwarSourcePart[];
  /** Links to these hosts (and their subdomains) open without the confirmation dialog. Same-origin links always do. */
  trustedLinkHosts?: readonly string[];
  className?: string;
}

type StreamdownProps = ComponentProps<typeof Streamdown>;

// Module-level so its identity never changes: Streamdown re-renders every block when it does.
// Streamdown's defaults (raw HTML, sanitize, harden) stay first; ours run on the sanitized tree.
const rehypePlugins: NonNullable<StreamdownProps['rehypePlugins']> = [
  ...Object.values(defaultRehypePlugins),
  rehypeDir,
  rehypeCitations,
  rehypeBlockedLinks,
];

/** The message's sources by number, for the citation markers. */
const SourcesContext = createContext<ReadonlyMap<number, HiwarSourcePart>>(new Map());

/**
 * A `[n]` that rehypeCitations found: a marker when the message has source n, otherwise the text as
 * written. Reads the sources from context, so a marker appears as soon as its source arrives.
 */
function MarkdownCitation({ node, children }: Record<string, unknown> & ExtraProps) {
  const source = useContext(SourcesContext).get(Number(node?.properties?.dataIndex));
  return source ? <CitationMarker source={source} /> : <>{children as ReactNode}</>;
}

// As in the approved design: copy on code blocks; no download, no table toolbar.
const controls: StreamdownProps['controls'] = { code: { copy: true, download: false }, table: false };

// Streamdown's own code block, styled as the Figma CodeBlock (DESIGN.md). CSS only: overriding
// `pre` or `code` would drop highlighting (spike A3). The whole block is LTR, header included
// (D14): Streamdown sets dir="ltr" on it, and direction:ltr keeps that if its markup changes.
// ml-0 and right-4 are physical on purpose: they replace Streamdown's own ml-1 and right-2.
// Tables need no CSS: rehypeDir gives each table one direction and isolates cell text (A2).
const markdownClassName = [
  // The block: bg/code inside border/default, radius/lg (rounded-xl here), no inner padding.
  '[&_[data-streamdown=code-block]]:[direction:ltr] [&_[data-streamdown=code-block]]:gap-0 [&_[data-streamdown=code-block]]:overflow-hidden [&_[data-streamdown=code-block]]:bg-code [&_[data-streamdown=code-block]]:p-0',
  // Header, 40 px and a border: the language in 12/16 mono, secondary text.
  '[&_[data-streamdown=code-block-header]]:h-auto [&_[data-streamdown=code-block-header]]:border-b [&_[data-streamdown=code-block-header]]:px-4 [&_[data-streamdown=code-block-header]]:py-3 [&_[data-streamdown=code-block-header]>span]:ml-0',
  // The copy button, centred at the header's end. Streamdown floats it in a pill (top-2 fits):
  // move it in line with the header's padding and drop the pill.
  '[&_[data-streamdown=code-block]>div:has(>[data-streamdown=code-block-actions])]:right-4',
  '[&_[data-streamdown=code-block-actions]]:border-0 [&_[data-streamdown=code-block-actions]]:bg-transparent [&_[data-streamdown=code-block-actions]]:p-0 [&_[data-streamdown=code-block-actions]]:backdrop-blur-none',
  '[&_[data-streamdown=code-block-copy-button]]:rounded-sm [&_[data-streamdown=code-block-copy-button]]:px-2 [&_[data-streamdown=code-block-copy-button]]:py-1 [&_[data-streamdown=code-block-copy-button]]:text-xs [&_[data-streamdown=code-block-copy-button]]:font-medium [&_[data-streamdown=code-block-copy-button]]:outline-none [&_[data-streamdown=code-block-copy-button]]:focus-visible:ring-3 [&_[data-streamdown=code-block-copy-button]]:focus-visible:ring-ring/50',
  // The code: 13/21 in text/code, with 16 × 12 px around it and no second frame.
  '[&_[data-streamdown=code-block-body]]:rounded-none [&_[data-streamdown=code-block-body]]:border-0 [&_[data-streamdown=code-block-body]]:bg-transparent [&_[data-streamdown=code-block-body]]:px-4 [&_[data-streamdown=code-block-body]]:py-3 [&_[data-streamdown=code-block-body]]:text-[13px]/[21px] [&_[data-streamdown=code-block-body]]:text-code-foreground',
  // Line numbers (not in the Figma) in secondary text: Streamdown's half-strength default is
  // about 2.2:1 on bg/code, under WCAG AA's 4.5:1 for text.
  '[&_[data-streamdown=code-block-body]_code>span]:before:text-muted-foreground',
  // Arabic pages give every element taller lines (globals.css, :lang(ar)): right for prose, but
  // code keeps the block's own 12/16 and 13/21, so its lines stay even in either language.
  '[&_[data-streamdown=code-block]_:is(pre,code,span)]:[line-height:inherit]',
].join(' ');

/** The copy button's visible labels, for the icons below: Streamdown gives icons none of our props. */
const CodeLabelsContext = createContext<Pick<HiwarStrings, 'copy' | 'copied'>>({ copy: '', copied: '' });

// Hiwar's icons in Streamdown's copy button, each with its visible label, as in the Figma
// CodeBlock. The button's name stays `copyCode` ("Copy code"), which contains the label.
// Module-level, so their identity never changes and Streamdown never re-renders blocks for them.
const icons: Partial<IconMap> = {
  CopyIcon: function CopyCodeIcon() {
    return <LabelledIcon icon={CopyIcon} label={useContext(CodeLabelsContext).copy} />;
  },
  CheckIcon: function CopiedCodeIcon() {
    return <LabelledIcon icon={CheckIcon} label={useContext(CodeLabelsContext).copied} />;
  },
};

const NO_HOSTS: readonly string[] = [];
const NO_SOURCES: readonly HiwarSourcePart[] = [];

export function Markdown({
  children,
  strings,
  streaming = false,
  sources = NO_SOURCES,
  trustedLinkHosts = NO_HOSTS,
  className,
}: MarkdownProps) {
  const hostsKey = trustedLinkHosts.join('\n');
  // By content: adapters build new parts on every update, and a new map would re-render every marker.
  const sourcesKey = JSON.stringify(sources);
  const sourcesByIndex = useMemo(
    () => new Map((JSON.parse(sourcesKey) as HiwarSourcePart[]).map((source) => [source.index, source])),
    [sourcesKey],
  );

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
      [CITATION_TAG]: MarkdownCitation,
      [BLOCKED_LINK_TAG]: function MarkdownBlockedLink({ children }: Record<string, unknown>) {
        return <BlockedLink label={strings.linkBlocked}>{children as ReactNode}</BlockedLink>;
      },
    }),
    [strings],
  );

  const translations = useMemo(() => toStreamdownTranslations(strings), [strings]);
  const codeLabels = useMemo(() => ({ copy: strings.copy, copied: strings.copied }), [strings]);

  const codePlugin = useCodePlugin(children);
  const plugins = useMemo<PluginConfig | undefined>(() => (codePlugin ? { code: codePlugin } : undefined), [codePlugin]);

  return (
    <CodeLabelsContext.Provider value={codeLabels}>
      <SourcesContext.Provider value={sourcesByIndex}>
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
          plugins={plugins}
          icons={icons}
          // Streamdown's default, kept on purpose (T2.1). The numbers are CSS, so copying skips them.
          lineNumbers
          className={cn(markdownClassName, className)}
        >
          {/* remend repairs most unfinished markdown; holdBack hides what it leaves as typed. */}
          {streaming ? holdBack(children) : children}
        </Streamdown>
      </SourcesContext.Provider>
    </CodeLabelsContext.Provider>
  );
}

type CodePlugin = NonNullable<PluginConfig['code']>;

// One Shiki for the whole page, loaded the first time some markdown has a code fence.
let loadedCodePlugin: CodePlugin | undefined;
let loadingCodePlugin: Promise<CodePlugin> | undefined;

/** A fenced code block (``` or ~~~): the code Shiki highlights. Indented code has no language. */
const CODE_FENCE = /^ {0,3}(?:`{3}|~{3})/m;

/**
 * Highlighting for code blocks. Shiki is big, so it loads on demand, from its own chunk
 * (code-highlighting.ts), once `markdown` has a code fence. Until it has loaded, or if loading
 * fails, code shows unhighlighted.
 */
function useCodePlugin(markdown: string): CodePlugin | undefined {
  const needed = CODE_FENCE.test(markdown);
  const [plugin, setPlugin] = useState(loadedCodePlugin);

  useEffect(() => {
    if (!needed || plugin) return;
    let current = true;
    loadingCodePlugin ??= import('./code-highlighting').then((module) => (loadedCodePlugin = module.codePlugin));
    loadingCodePlugin.then(
      (loaded) => {
        if (current) setPlugin(loaded);
      },
      () => {
        loadingCodePlugin = undefined; // the next reply with code tries again
      },
    );
    return () => {
      current = false;
    };
  }, [needed, plugin]);

  return plugin;
}

function LabelledIcon({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <Icon aria-hidden className="size-4 shrink-0" />
      {label}
    </span>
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

/** A link the sanitizer removed: its text stays, followed by a label in the UI's language (T5.1). */
function BlockedLink({ children, label }: { children: ReactNode; label: string }) {
  return (
    <span data-hiwar="link-blocked" className="text-muted-foreground">
      {children} <span className="text-xs">({label})</span>
    </span>
  );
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
