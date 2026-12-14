'use client';

import { ArrowDownIcon } from 'lucide-react';
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStickToBottom } from 'use-stick-to-bottom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { pendingApprovals } from '../core/approval';
import { firstSentence } from '../core/first-sentence';
import type { HiwarStrings } from '../core/strings';
import type { HiwarMessage, HiwarToolPart, Locale } from '../core/types';
import { useHiwar } from './hiwar-provider';
import { Message } from './message';

/**
 * The scrolling conversation (T1.5). It stays pinned to the newest text while a reply streams,
 * unless the user scrolls up; then "Jump to latest" brings them back. One polite live region
 * says when a reply ends, with the first sentence of its last piece of text; the streaming text
 * itself is never announced (AUDIT M11).
 *
 * Give it a height, e.g. `flex-1` in a full-height column: it scrolls inside itself.
 */
export interface ThreadProps {
  messages: readonly HiwarMessage[];
  /** Shown while there are no messages, e.g. a greeting or suggested questions. */
  empty?: ReactNode;
  /** Name above assistant replies. Default: the `assistant` string. */
  assistantName?: string;
  /** Links to these hosts (and their subdomains) open without the confirmation dialog. */
  trustedLinkHosts?: readonly string[];
  /**
   * Asks for a reply again, e.g. `chat.retry` (T2.4). Retry shows under the latest reply only,
   * once it has finished, stopped or failed: retrying an earlier one would drop everything after it.
   */
  onRetry?: (messageId: string) => void;
  /**
   * Answer a tool call that waits for a person's yes, e.g. `chat.approve` and `chat.reject` (T3.2).
   * Like Retry, Approve and Reject show in the latest reply only, once it has ended: an earlier
   * request, or one with a question asked after it, shows what was asked and nothing to press.
   * Both are needed for the buttons to show.
   */
  onApprove?: (approvalId: string) => void;
  onReject?: (approvalId: string, reason?: string) => void;
  /**
   * Edit a message you sent, e.g. `chat.edit` (T4.1). Every user message gets an Edit button, but only
   * while no reply is streaming: sending the edit drops everything after that message and asks for a
   * new reply, which a reply still arriving would collide with.
   */
  onEdit?: (messageId: string, text: string) => void;
  className?: string;
}

export function Thread({
  messages,
  empty,
  assistantName,
  trustedLinkHosts,
  onRetry,
  onApprove,
  onReject,
  onEdit,
  className,
}: ThreadProps) {
  const { dir, locale, strings } = useHiwar();
  const reduceMotion = usePrefersReducedMotion();
  const { scrollRef, contentRef, isAtBottom, scrollToBottom } = useStickToBottom({
    initial: 'instant',
    resize: reduceMotion ? 'instant' : 'smooth',
  });
  const announcement = useReplyAnnouncement(messages, strings, locale);

  // Adapters give new `retry`, `approve` and `reject` functions with every update; stable ones keep
  // the other messages from re-rendering while a reply streams (AUDIT M8).
  const handlers = useRef({ onRetry, onApprove, onReject, onEdit });
  useLayoutEffect(() => {
    handlers.current = { onRetry, onApprove, onReject, onEdit };
  });
  const retry = useCallback(
    (messageId: string) => {
      // The button goes away with the reply it was under: keep focus in the conversation rather than on <body>.
      scrollRef.current?.focus({ preventScroll: true });
      handlers.current.onRetry?.(messageId);
    },
    [scrollRef],
  );
  // Approve and Reject don't touch focus: their card stays, and moves it to its own result (ApprovalCard).
  const approve = useCallback((approvalId: string) => handlers.current.onApprove?.(approvalId), []);
  const reject = useCallback(
    (approvalId: string, reason?: string) => handlers.current.onReject?.(approvalId, reason),
    [],
  );
  const edit = useCallback(
    (messageId: string, text: string) => {
      // The box goes away with the message it edited: keep focus in the conversation rather than on <body>.
      scrollRef.current?.focus({ preventScroll: true });
      handlers.current.onEdit?.(messageId, text);
    },
    [scrollRef],
  );
  // Edit is for the moment no reply is on its way: the new question would collide with it.
  const editable = onEdit !== undefined && !messages.some((message) => message.status === 'streaming');
  // Retry, Approve and Reject go to the last message alone. A reply shows them once it has ended
  // (MessageActions, ApprovalCard); a question has none.
  const latestId = messages.at(-1)?.id;
  const retryId = onRetry ? latestId : undefined;
  const answerId = onApprove && onReject ? latestId : undefined;

  const jumpToLatest = () => {
    // The button goes away at the bottom: keep focus in the conversation rather than on <body>.
    scrollRef.current?.focus({ preventScroll: true });
    void scrollToBottom(reduceMotion ? 'instant' : 'smooth');
  };

  return (
    <div dir={dir} lang={locale} data-hiwar="thread" className={cn('relative flex min-h-0 flex-col', className)}>
      <div
        ref={scrollRef}
        role="region"
        aria-label={strings.conversation}
        // Focusable so keyboard users can scroll it even when no message has a link or button.
        tabIndex={0}
        // `relative`: the screen-reader-only labels inside are absolutely positioned. Without a positioned
        // scroller they hang below the thread and make the whole page scrollable (found in T4.3).
        // No scroll anchoring while following: when late fonts or highlighted code move content, anchoring
        // can scroll up a few pixels, and use-stick-to-bottom reads any upward scroll as the user leaving.
        // Once they do scroll up it is back on, so what they are reading stays put.
        className={cn(
          'relative min-h-0 flex-1 overflow-y-auto outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset',
          isAtBottom && '[overflow-anchor:none]',
        )}
      >
        <div ref={contentRef} className="mx-auto flex w-full max-w-[calc(720px+3rem)] flex-col gap-6 px-6 py-8">
          {messages.length === 0
            ? empty
            : messages.map((message) => (
                <Message
                  key={message.id}
                  message={message}
                  assistantName={assistantName}
                  trustedLinkHosts={trustedLinkHosts}
                  onRetry={message.id === retryId ? retry : undefined}
                  onApprove={message.id === answerId ? approve : undefined}
                  onReject={message.id === answerId ? reject : undefined}
                  // Only a user message can be edited; replies keep one prop for the whole stream.
                  onEdit={message.role === 'user' && editable ? edit : undefined}
                />
              ))}
        </div>
      </div>

      {!isAtBottom && (
        <Button
          type="button"
          variant="outline"
          onClick={jumpToLatest}
          // Opaque in both themes, hovered too: it floats over the text, and the outline
          // variant's dark backgrounds (input/30, input/50) would let that text show through.
          className="absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full bg-card shadow-md dark:bg-card dark:hover:bg-muted"
        >
          <ArrowDownIcon aria-hidden />
          {strings.jumpToLatest}
        </Button>
      )}

      <div role="status" data-hiwar="announcer" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}

/**
 * What the live region says: nothing while a reply streams, then how it ended: "Reply finished"
 * and the first sentence of its last piece of text (then "Approval needed: tool" when the reply ends
 * on a request), "Reply stopped", or the error. Emptied when
 * the next reply starts, so the same words are announced again. A thread that loads already
 * finished says nothing.
 */
function useReplyAnnouncement(messages: readonly HiwarMessage[], strings: HiwarStrings, locale: Locale): string {
  const streaming = messages.some((message) => message.status === 'streaming');
  const [wasStreaming, setWasStreaming] = useState(streaming);
  const [announcement, setAnnouncement] = useState('');

  // Updated while rendering, not in an effect, so the region changes in the same commit as the
  // message (react.dev: "Adjusting some state when a prop changes").
  if (streaming !== wasStreaming) {
    setWasStreaming(streaming);
    setAnnouncement(streaming ? '' : describeEnd(messages.findLast((m) => m.role === 'assistant'), pendingApprovals(messages), strings, locale));
  }
  return announcement;
}

function describeEnd(reply: HiwarMessage | undefined, waiting: readonly HiwarToolPart[], strings: HiwarStrings, locale: Locale): string {
  if (!reply) return '';
  if (reply.status === 'stopped') return strings.stopped;
  if (reply.status === 'error') return strings.errorGeneric;
  // The last text, not the first: a reply goes on after a tool call, and after an approval it goes on
  // in the same message, so what changed is at its end (T3.2).
  const last = reply.parts.findLast((part) => part.type === 'text' && part.text.trim() !== '');
  const sentence = last?.type === 'text' ? firstSentence(last.text, locale) : '';
  const done = sentence ? `${strings.replyFinished}: ${sentence}` : strings.replyFinished;
  // A request that waits is said with the end of the reply: that is when it arrives (T5.1).
  if (waiting.length === 0) return done;
  const pause = /[.!?؟…]$/.test(done) ? ' ' : '. ';
  return `${done}${pause}${strings.approvalNeeded}: ${waiting.map((tool) => tool.name).join(locale === 'ar' ? '، ' : ', ')}`;
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeToReducedMotion(onChange: () => void): () => void {
  const query = typeof window === 'undefined' ? undefined : window.matchMedia?.(REDUCED_MOTION);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

/** Follows the OS setting; scrolling jumps instead of gliding when motion is reduced. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia?.(REDUCED_MOTION).matches ?? false,
    () => false,
  );
}
