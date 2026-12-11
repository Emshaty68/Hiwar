'use client';

import { CheckIcon, CopyIcon, RefreshCwIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { copyText } from '../core/copy-text';
import type { HiwarMessage, HiwarSourcePart } from '../core/types';
import { SourceList, SourcesButton } from './citation';
import { useHiwar } from './hiwar-provider';

/** How long Copy shows its check and says "Copied" after copying. */
export const COPIED_MS = 2000;

export interface MessageActionsProps {
  /** An assistant reply. */
  message: HiwarMessage;
  /**
   * Asks for the reply again. Retry shows only when this is given and the reply isn't streaming.
   * The Thread gives it to the latest reply alone: retrying an earlier one would drop the rest.
   */
  onRetry?: (messageId: string) => void;
  className?: string;
}

/**
 * The row under a reply (T2.4; DESIGN.md, MessageActions): Copy, Retry, then the sources chip, at
 * the start side, with the source list under the row when the chip opens it.
 *
 * Copy shows once the reply has text and has stopped streaming, stopped and failed replies too. It
 * puts the reply's markdown on the clipboard, its sources listed at the end (`copyText`).
 */
export function MessageActions({ message, onRetry, className }: MessageActionsProps) {
  const { strings } = useHiwar();
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const listId = useId();
  const sources = message.parts.filter((part): part is HiwarSourcePart => part.type === 'source');
  const done = message.status !== 'streaming';
  const canCopy = done && message.parts.some((part) => part.type === 'text' && part.text.trim() !== '');
  const retry = done ? onRetry : undefined;
  if (!canCopy && !retry && sources.length === 0) return null;

  return (
    <div data-hiwar="message-actions" className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-center gap-1">
        {canCopy && <CopyButton message={message} />}
        {retry && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={strings.retry}
            onClick={() => retry(message.id)}
            className={iconButton}
          >
            <RefreshCwIcon aria-hidden />
          </Button>
        )}
        {sources.length > 0 && (
          <SourcesButton
            count={sources.length}
            open={sourcesOpen}
            listId={listId}
            onToggle={() => setSourcesOpen((open) => !open)}
          />
        )}
      </div>
      {sourcesOpen && <SourceList id={listId} sources={sources} />}
    </div>
  );
}

/** The Figma's 32 px icon buttons: a 16 px icon in text/secondary, 8 px around it, radius/md. */
const iconButton = 'text-muted-foreground';

function CopyButton({ message }: { message: HiwarMessage }) {
  const { strings } = useHiwar();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyText(message.parts, strings));
    } catch {
      // Clipboard can be unavailable (permissions, insecure context); the reply stays on screen to select.
      return;
    }
    clearTimeout(timer.current);
    setCopied(true);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <>
      <Button type="button" variant="ghost" size="icon" aria-label={strings.copy} onClick={copy} className={iconButton}>
        {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
      </Button>
      {/* Always there, so screen readers hear "Copied" when it fills (a live region added with its text may not be read). */}
      <span role="status" className="sr-only">
        {copied ? strings.copied : ''}
      </span>
    </>
  );
}
