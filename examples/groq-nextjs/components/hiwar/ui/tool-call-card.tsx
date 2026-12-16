'use client';

import {
  CheckIcon,
  ChevronDownIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
  TriangleAlertIcon,
  WrenchIcon,
} from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatToolValue } from '../core/tool-value';
import type { HiwarToolPart, ToolState } from '../core/types';
import { useHiwar } from './hiwar-provider';

/**
 * The states the card draws, and how: the Figma's chips, accent/soft while the call runs,
 * success/soft when it is done and danger/soft when it failed. `awaiting-approval` and `denied`
 * belong to the ApprovalCard (T3.2) and draw nothing here.
 */
const looks = {
  'input-streaming': { label: 'toolRunning', Icon: LoaderCircleIcon, spin: true, chip: 'bg-accent text-primary' },
  running: { label: 'toolRunning', Icon: LoaderCircleIcon, spin: true, chip: 'bg-accent text-primary' },
  done: { label: 'toolDone', Icon: CheckIcon, spin: false, chip: 'bg-success-soft text-success' },
  error: { label: 'toolFailed', Icon: TriangleAlertIcon, spin: false, chip: 'bg-destructive-soft text-destructive' },
} as const;

const hasCard = (state: ToolState): state is keyof typeof looks => Object.hasOwn(looks, state);

export interface ToolCallCardProps {
  part: HiwarToolPart;
  /**
   * Whether the card starts open. Default: open while the call runs or has failed, closed once it
   * is done. Given, it holds for good: the card no longer closes itself when the call finishes.
   */
  defaultOpen?: boolean;
  /**
   * Asks for the reply again. A failed call shows Retry only when this is given: the AI SDK
   * can't retry one tool call, so what it asks for is the whole reply (`HiwarChat.retry`).
   */
  onRetry?: () => void;
  className?: string;
}

const header = 'flex w-full items-center justify-between gap-2 px-4 py-3 text-start outline-none';
const label = 'text-xs leading-4 font-medium text-muted-foreground';

/**
 * One tool call (T3.1; DESIGN.md, ToolCallCard): its name, a chip for how it is going, and under
 * a divider what went in and what came out. The header is a button that opens and closes the body.
 *
 * A call that is running or has failed starts open, so its input, its wait and its error show;
 * a finished one starts closed, so the answer is what the reader meets. A call that finishes
 * while on screen closes itself, unless the person already opened or closed it.
 *
 * Input and result are code: always LTR, even in an Arabic UI (D14).
 */
export function ToolCallCard({ part, defaultOpen, onRetry, className }: ToolCallCardProps) {
  const { strings } = useHiwar();
  const bodyId = useId();
  // Undefined until the person opens or closes the card; until then it follows its state.
  const [chosen, setChosen] = useState<boolean>();
  if (!hasCard(part.state)) return null;

  const look = looks[part.state];
  const running = part.state === 'input-streaming' || part.state === 'running';
  const failed = part.state === 'error';
  const open = chosen ?? defaultOpen ?? part.state !== 'done';

  const input = part.input !== undefined ? formatToolValue(part.input) : undefined;
  const result = part.state === 'done' && part.output !== undefined ? formatToolValue(part.output) : undefined;
  const errorText = failed && part.errorText ? part.errorText : undefined;
  const retry = failed ? onRetry : undefined;
  // A call with nothing to show has no body to open: its header is a plain row.
  const hasBody = running || input !== undefined || result !== undefined || errorText !== undefined || retry !== undefined;

  const headerContent = (
    <>
      <span className="flex min-w-0 items-center gap-2">
        <WrenchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span dir="ltr" className="min-w-0 truncate font-mono text-[13px] leading-5 font-medium">
          {part.name}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className={cn('flex items-center gap-1 rounded-2xl px-2 py-1 text-xs leading-4 font-medium', look.chip)}>
          <look.Icon aria-hidden className={cn('size-3.5 shrink-0', look.spin && 'motion-safe:animate-spin')} />
          {strings[look.label]}
        </span>
        {hasBody && (
          <ChevronDownIcon
            aria-hidden
            className={cn('size-4 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')}
          />
        )}
      </span>
    </>
  );

  return (
    <div
      data-hiwar="tool-call"
      data-state={part.state}
      className={cn('overflow-hidden rounded-xl border bg-card text-foreground', className)}
    >
      {hasBody ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setChosen(!open)}
          // Inset: the card clips its corners, which would cut an outer ring.
          className={cn(header, 'cursor-pointer hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50')}
        >
          {headerContent}
        </button>
      ) : (
        <div className={header}>{headerContent}</div>
      )}

      {hasBody && open && (
        <div id={bodyId} className="flex flex-col gap-2 border-t px-4 py-3">
          {input !== undefined && (
            <>
              <p className={label}>{strings.toolInput}</p>
              <Code>{input}</Code>
            </>
          )}
          {running && <p className="text-[13px] leading-5 text-muted-foreground">{strings.waitingForResult}</p>}
          {result !== undefined && (
            <>
              <p className={label}>{strings.toolOutput}</p>
              <Code>{result}</Code>
            </>
          )}
          {errorText !== undefined && (
            // The tool's own error, as the server sent it; unlike a reply's error, it is that call's result.
            <p className="flex items-start gap-2 rounded-lg bg-destructive-soft px-3 py-2 text-[13px] leading-5 text-destructive">
              <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span dir="auto" className="min-w-0 wrap-anywhere">
                {errorText}
              </span>
            </p>
          )}
          {retry && (
            <Button
              type="button"
              variant="outline"
              // Not `onClick={retry}`: that would hand the click event to a callback that takes none.
              onClick={() => retry()}
              className="h-auto gap-2 self-start border-input bg-transparent px-4 py-2 dark:bg-transparent"
            >
              <RefreshCwIcon aria-hidden />
              {strings.retry}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Text in the Figma's code box: LTR whatever the page's direction, and wrapped rather than scrolled. */
function Code({ children }: { children: ReactNode }) {
  return (
    <pre
      dir="ltr"
      className="rounded-lg bg-code px-3 py-2 text-start font-mono text-xs leading-[18px] whitespace-pre-wrap text-code-foreground wrap-anywhere"
    >
      {children}
    </pre>
  );
}
