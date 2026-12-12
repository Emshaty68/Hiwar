'use client';

import { CheckIcon, ShieldIcon, XIcon } from 'lucide-react';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { detectDirection } from '../core/direction';
import { formatTime } from '../core/format';
import { formatToolValue } from '../core/tool-value';
import type { HiwarToolPart } from '../core/types';
import { useHiwar } from './hiwar-provider';

export interface ApprovalCardProps {
  /**
   * The tool call that needs a person's yes, with its `approval`. The card draws nothing for a call
   * without one, or whose approval is neither waiting nor decided.
   */
  part: HiwarToolPart;
  /**
   * Answer the request, e.g. `chat.approve` and `chat.reject`. The Approve and Reject buttons, and
   * the line under them, show only when both are given: a request that waits without them (one in
   * an earlier reply, or while its reply streams) shows what is asked and nothing to press.
   */
  onApprove?: (approvalId: string) => void;
  onReject?: (approvalId: string, reason?: string) => void;
  className?: string;
}

/**
 * A tool call that needs a person's yes before it runs (T3.2; DESIGN.md, ApprovalCard): what is
 * asked, then Approve and Reject. Reject asks for a reason, which is optional and goes back to the
 * model. Once decided, the card is locked: the same request, with the answer where the buttons were.
 *
 * The amber border and header wash show only while the request waits. A decided card keeps the
 * title and goes neutral, so it still reads as the record of what was asked and answered; the
 * call itself then shows in its own ToolCallCard under it.
 *
 * The tool's name and input are code: always LTR, even in an Arabic UI (D14).
 */
export function ApprovalCard({ part, onApprove, onReject, className }: ApprovalCardProps) {
  const { dir, locale, numberingSystem, strings } = useHiwar();
  const titleId = useId();
  const reasonId = useId();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  // Set by the first press of Approve or of the Reject that confirms: a second press does nothing, and
  // the decision that follows (from this card) moves focus to its result, where the buttons were.
  const answered = useRef(false);
  const backToButtons = useRef(false);
  const composing = useRef(false);
  const result = useRef<HTMLParagraphElement>(null);
  const rejectButton = useRef<HTMLButtonElement>(null);
  const reasonField = useRef<HTMLInputElement>(null);

  const approval = part.approval;
  const decision = approval?.decision;

  // The buttons go away with the decision, and focus with them: keep it on the card, on its result.
  // Only for an answer given here; a card that arrives already decided, or that was decided elsewhere,
  // doesn't take focus from where the person is.
  useEffect(() => {
    if (decision && answered.current) result.current?.focus();
  }, [decision]);

  useEffect(() => {
    if (rejecting) reasonField.current?.focus();
  }, [rejecting]);

  // Back from the reason field: to the Reject that opened it, not to <body>.
  useEffect(() => {
    if (!rejecting && backToButtons.current) {
      backToButtons.current = false;
      rejectButton.current?.focus();
    }
  }, [rejecting]);

  const pending = approval !== undefined && decision === undefined && part.state === 'awaiting-approval';
  if (!approval || (!pending && decision === undefined)) return null;

  const input = part.input !== undefined ? formatToolValue(part.input) : undefined;
  const requestReason = approval.requestReason?.trim();
  const canAnswer = pending && onApprove !== undefined && onReject !== undefined;
  // Only an approval has a time; Reject shows no time, as in the Figma.
  const time = decision === 'approved' && approval.decidedAt ? formatTime(locale, approval.decidedAt, { numberingSystem }) : '';
  const givenReason = decision === 'rejected' ? approval.reason?.trim() : undefined;

  const approve = () => {
    if (answered.current) return;
    answered.current = true;
    onApprove?.(approval.id);
  };
  const confirmReject = () => {
    if (answered.current) return;
    answered.current = true;
    onReject?.(approval.id, reason.trim() || undefined);
  };
  const cancelReject = () => {
    backToButtons.current = true;
    setReason('');
    setRejecting(false);
  };
  const onReasonKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // An IME (Japanese, Chinese, Korean…) uses Enter to pick a word and Escape to drop one: neither is
    // ours. Safari ends the composition before that keydown, so there only keyCode 229 shows it (as in the Composer).
    if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      confirmReject();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelReject();
    }
  };

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-hiwar="approval"
      data-state={decision ?? 'pending'}
      className={cn('overflow-hidden rounded-xl border bg-card text-foreground', pending && 'border-warning', className)}
    >
      <div className={cn('flex items-center gap-2 px-4 py-3', pending ? 'bg-warning-soft' : 'bg-muted')}>
        <ShieldIcon aria-hidden className={cn('size-4 shrink-0', pending ? 'text-warning' : 'text-muted-foreground')} />
        <p id={titleId} className="text-sm leading-5 font-semibold">
          {strings.approvalNeeded}
        </p>
      </div>

      <div className="flex flex-col gap-3 p-4">
        {requestReason && (
          // The server's own words, in whatever language it wrote them.
          <p dir="auto" className="text-sm leading-[22px] wrap-anywhere">
            {requestReason}
          </p>
        )}

        <div className="flex flex-col gap-1 rounded-lg bg-muted p-3">
          <p dir="ltr" className="font-mono text-xs leading-4 text-muted-foreground wrap-anywhere">
            {part.name}
          </p>
          {input !== undefined && (
            <pre dir="ltr" className="text-start font-mono text-xs leading-[18px] whitespace-pre-wrap wrap-anywhere">
              {input}
            </pre>
          )}
        </div>

        {canAnswer && !rejecting && (
          <div className="flex flex-wrap items-center gap-2">
            {/* The Figma's filled button has no border, so it is 36 tall beside the outlined one's 38. */}
            <Button type="button" onClick={approve} className="h-auto gap-2 border-0 px-4 py-2">
              <CheckIcon aria-hidden />
              {strings.approve}
            </Button>
            <Button
              ref={rejectButton}
              type="button"
              variant="outline"
              onClick={() => setRejecting(true)}
              className="h-auto gap-2 border-input bg-transparent px-4 py-2 dark:bg-transparent"
            >
              <XIcon aria-hidden />
              {strings.reject}
            </Button>
          </div>
        )}

        {canAnswer && rejecting && (
          <div className="flex flex-col gap-2">
            <label htmlFor={reasonId} className="text-xs leading-4 font-medium text-muted-foreground">
              {strings.rejectReason}
            </label>
            <input
              id={reasonId}
              ref={reasonField}
              type="text"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              onKeyDown={onReasonKeyDown}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              // Follows the text as it is typed; while empty, the UI's direction.
              dir={detectDirection(reason, dir)}
              autoComplete="off"
              enterKeyHint="done"
              className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-start text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={confirmReject}
                className="h-auto gap-2 border-input bg-transparent px-4 py-2 dark:bg-transparent"
              >
                <XIcon aria-hidden />
                {strings.reject}
              </Button>
              <Button type="button" variant="ghost" onClick={cancelReject} className="h-auto px-4 py-2">
                {strings.cancel}
              </Button>
            </div>
          </div>
        )}

        {canAnswer && <p className="text-xs leading-4 text-muted-foreground">{strings.nothingSentUntilApproved}</p>}

        {decision && (
          <p
            ref={result}
            data-hiwar="approval-result"
            // Focusable by script only: it takes focus when the buttons that had it go away, and is not a tab stop.
            tabIndex={-1}
            className={cn(
              'flex w-fit items-center gap-1 rounded-2xl px-2 py-1 text-xs leading-4 font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              decision === 'approved' ? 'bg-success-soft text-success' : 'bg-destructive-soft text-destructive',
            )}
          >
            {decision === 'approved' ? <CheckIcon aria-hidden className="size-3.5 shrink-0" /> : <XIcon aria-hidden className="size-3.5 shrink-0" />}
            {/* An inline child matches `:lang(ar)` itself, which sets Arabic's taller line-height: it takes the chip's 16 px instead. */}
            <span className="leading-[inherit]">
              {decision === 'approved' ? strings.approved : strings.rejected}
              {time && (
                <>
                  {' · '}
                  {/* Isolated: the time's own digits and AM/PM must not reorder around the words before it in an RTL line. */}
                  <bdi className="leading-[inherit]">{time}</bdi>
                </>
              )}
            </span>
          </p>
        )}

        {givenReason && (
          <p className="text-[13px] leading-5 text-muted-foreground wrap-anywhere">
            {strings.reasonLabel} <bdi className="leading-[inherit]">{givenReason}</bdi>
          </p>
        )}
      </div>
    </div>
  );
}
