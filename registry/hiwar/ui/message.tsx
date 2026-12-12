'use client';

import { LoaderCircleIcon, SparkleIcon, TriangleAlertIcon } from 'lucide-react';
import { Fragment, memo } from 'react';
import { cn } from '@/lib/utils';
import { detectDirection } from '../core/direction';
import type { HiwarMessage, HiwarPart, HiwarSourcePart } from '../core/types';
import { ApprovalCard } from './approval-card';
import { useHiwar } from './hiwar-provider';
import { Markdown } from './markdown';
import { MessageActions } from './message-actions';
import { ToolCallCard } from './tool-call-card';

/**
 * One message (T1.5). The user's message is a bubble on the end side; an assistant reply is a
 * document under the assistant's name, with a status line while it waits for its first words
 * and when it was stopped or failed (DESIGN.md principles 1 and 4).
 *
 * Renders text and sources (T2.3): `[n]` in the text is a citation marker, and the sources are
 * listed under the reply. Under a reply, Copy and Retry (T2.4). A tool call is a card among the
 * text, in the order it came (T3.1). A call that needs a yes comes first as an ApprovalCard, and
 * keeps it once decided, with the call's own card after it (T3.2). Files come in T4.
 */
export interface MessageProps {
  message: HiwarMessage;
  /** Name above assistant replies. Default: the `assistant` string ("المساعد" / "Assistant"). */
  assistantName?: string;
  /** Links to these hosts (and their subdomains) open without the confirmation dialog. */
  trustedLinkHosts?: readonly string[];
  /** Asks for this reply again; Retry shows under the reply only when this is given (MessageActions). */
  onRetry?: (messageId: string) => void;
  /**
   * Answer an approval request in this reply (T3.2). A request shows Approve and Reject when both are
   * given and the reply has ended, also when it was stopped or failed; while it streams, or without
   * them, it shows what is asked and nothing to press (ApprovalCard).
   */
  onApprove?: (approvalId: string) => void;
  onReject?: (approvalId: string, reason?: string) => void;
  className?: string;
}

export const Message = memo(function Message({
  message,
  assistantName,
  trustedLinkHosts,
  onRetry,
  onApprove,
  onReject,
  className,
}: MessageProps) {
  return message.role === 'user' ? (
    <UserMessage message={message} className={className} />
  ) : (
    <AssistantMessage
      message={message}
      name={assistantName}
      trustedLinkHosts={trustedLinkHosts}
      onRetry={onRetry}
      onApprove={onApprove}
      onReject={onReject}
      className={className}
    />
  );
}, sameProps);

function UserMessage({ message, className }: { message: HiwarMessage; className?: string }) {
  const { dir, strings } = useHiwar();
  const texts = textsOf(message.parts);

  return (
    <div data-hiwar="message" data-role="user" data-status={message.status} className={cn('flex justify-end', className)}>
      {texts.length > 0 && (
        // The smaller corner (the "tail") is the bottom one on the end side, where the bubble sits.
        <div className="max-w-[80%] rounded-2xl rounded-ee-sm bg-accent px-4 py-3 text-[15px] leading-6 text-foreground">
          <span className="sr-only">{strings.you}: </span>
          {texts.map((text, index) => (
            // Each paragraph takes the direction of its own text (majority of letters), not the page's.
            <p key={index} dir={detectDirection(text, dir)} className="whitespace-pre-wrap wrap-anywhere">
              {text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function AssistantMessage({
  message,
  name,
  trustedLinkHosts,
  onRetry,
  onApprove,
  onReject,
  className,
}: {
  message: HiwarMessage;
  name?: string;
  trustedLinkHosts?: readonly string[];
  onRetry?: (messageId: string) => void;
  onApprove?: (approvalId: string) => void;
  onReject?: (approvalId: string, reason?: string) => void;
  className?: string;
}) {
  const { locale, strings } = useHiwar();
  const streaming = message.status === 'streaming';
  const lastText = message.parts.findLastIndex((part) => part.type === 'text');
  // A tool call that is running is the activity on screen: "Writing a reply…" is for when nothing else shows it.
  const toolRunning = message.parts.some(
    (part) => part.type === 'tool' && (part.state === 'input-streaming' || part.state === 'running'),
  );
  const waiting = streaming && textsOf(message.parts).length === 0 && !toolRunning;
  const sources = message.parts.filter((part): part is HiwarSourcePart => part.type === 'source');
  // A failed tool call asks for the whole reply again, like Retry under it: once the reply has ended.
  const retry = onRetry && !streaming ? () => onRetry(message.id) : undefined;
  // A request is answered once its reply has ended, as Retry is: while the reply streams there is
  // nothing to decide yet, or the answer already given is being followed.
  const answerable = !streaming;

  return (
    <div
      data-hiwar="message"
      data-role="assistant"
      data-status={message.status}
      // Body text: Arabic 16/28, English 15/24 (DESIGN.md, Type).
      className={cn('flex flex-col gap-4', locale === 'ar' ? 'text-base' : 'text-[15px]', className)}
    >
      <div className="flex items-center gap-2">
        <span aria-hidden className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-accent text-primary">
          <SparkleIcon className="size-3.5" />
        </span>
        <span dir="auto" className="text-[13px] leading-5 font-semibold">
          {name ?? strings.assistant}
        </span>
      </div>

      {message.parts.map((part, index) => {
        if (part.type === 'text' && part.text.trim()) {
          return (
            <Markdown
              key={index}
              strings={strings}
              streaming={streaming && index === lastText}
              sources={sources}
              trustedLinkHosts={trustedLinkHosts}
            >
              {part.text}
            </Markdown>
          );
        }
        if (part.type !== 'tool') return null;
        // Each draws nothing for the states that aren't its own: the approval is first, the call's card follows.
        return (
          <Fragment key={index}>
            <ApprovalCard part={part} onApprove={answerable ? onApprove : undefined} onReject={answerable ? onReject : undefined} />
            <ToolCallCard part={part} onRetry={retry} />
          </Fragment>
        );
      })}

      {waiting && (
        <p data-hiwar="status" className="flex items-center gap-2 text-[13px] leading-5 text-muted-foreground">
          <LoaderCircleIcon aria-hidden className="size-4 shrink-0 motion-safe:animate-spin" />
          {strings.replying}
        </p>
      )}
      {message.status === 'stopped' && (
        <p data-hiwar="status" className="text-[13px] leading-5 text-muted-foreground">
          {strings.stopped}
        </p>
      )}
      {message.status === 'error' && (
        <p
          data-hiwar="status"
          className="flex items-start gap-2 rounded-lg bg-destructive-soft px-3 py-2 text-[13px] leading-5 text-destructive"
        >
          <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {strings.errorGeneric}
        </p>
      )}
      <MessageActions message={message} onRetry={onRetry} />
    </div>
  );
}

function textsOf(parts: readonly HiwarPart[]): string[] {
  return parts.flatMap((part) => (part.type === 'text' && part.text.trim() ? [part.text] : []));
}

/**
 * Adapters build new message objects on every update, so compare content instead of identity:
 * while a reply streams, only that message re-renders, not the whole thread (AUDIT M8).
 */
function sameProps(prev: MessageProps, next: MessageProps): boolean {
  return (
    prev.assistantName === next.assistantName &&
    prev.className === next.className &&
    prev.onRetry === next.onRetry &&
    prev.onApprove === next.onApprove &&
    prev.onReject === next.onReject &&
    (prev.trustedLinkHosts ?? []).join('\n') === (next.trustedLinkHosts ?? []).join('\n') &&
    sameMessage(prev.message, next.message)
  );
}

function sameMessage(a: HiwarMessage, b: HiwarMessage): boolean {
  if (a === b) return true;
  return (
    a.id === b.id &&
    a.role === b.role &&
    a.status === b.status &&
    a.error?.message === b.error?.message &&
    a.parts.length === b.parts.length &&
    a.parts.every((part, index) => samePart(part, b.parts[index]!))
  );
}

function samePart(a: HiwarPart, b: HiwarPart): boolean {
  if (a.type === 'text' && b.type === 'text') return a.text === b.text;
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
