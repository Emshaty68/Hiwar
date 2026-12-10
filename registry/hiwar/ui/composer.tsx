'use client';

import { ArrowUpIcon } from 'lucide-react';
import {
  type KeyboardEvent,
  type RefObject,
  type SVGProps,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { detectDirection } from '../core/direction';
import type { HiwarChat } from '../core/types';
import { useHiwar } from './hiwar-provider';

/**
 * The message box (T1.6). It grows with its text up to eight lines, takes the direction of what
 * is typed (majority of letters, the same rule as the messages: ARCHITECTURE.md §5), sends on
 * Enter and adds a line on Shift+Enter, and never sends while an IME is composing. While a reply
 * streams, Send becomes Stop.
 *
 * Attachments come in T4.2.
 */
export interface ComposerProps {
  /** `HiwarChat.status`. While `streaming`, Send becomes Stop and Enter doesn't send. */
  status: HiwarChat['status'];
  /** Gets the text without leading or trailing whitespace; the box then empties itself. */
  onSend: (text: string) => void;
  /** Stops the reply that is streaming. */
  onStop: () => void;
  /** Text already in the box when it first renders. */
  defaultValue?: string;
  /** Default: the `composerPlaceholder` string. It is also the box's accessible name. */
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
}

/**
 * Stop takes Send's place under the pointer, so the second click of a double-click on Send would
 * stop the reply it just asked for. A Stop click this soon after sending is ignored.
 */
const STOP_GUARD_MS = 400;

export function Composer({ status, onSend, onStop, defaultValue = '', placeholder, autoFocus, className }: ComposerProps) {
  const { dir, locale, strings } = useHiwar();
  const [value, setValue] = useState(defaultValue);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const sentAt = useRef(Number.NEGATIVE_INFINITY);
  const hintId = useId();
  const streaming = status === 'streaming';
  const text = value.trim();
  const label = placeholder ?? strings.composerPlaceholder;

  useAutoGrow(textareaRef, value);

  const send = () => {
    if (streaming || !text) return;
    onSend(text);
    setValue('');
    sentAt.current = performance.now();
    textareaRef.current?.focus();
  };

  const stop = () => {
    if (performance.now() - sentAt.current < STOP_GUARD_MS) return;
    onStop();
    // The Stop button is about to become Send: keep focus in the box, not on <body>.
    textareaRef.current?.focus();
  };

  // Send and Stop replace each other. If the one going away has keyboard focus (Stop, when a reply
  // ends on its own), focus would drop to <body>: move it to the box first. React runs a ref's
  // cleanup before it removes the element, so the button still has focus then.
  const keepFocusInComposer = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    return () => {
      if (document.activeElement === button) textareaRef.current?.focus();
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    // An IME (Japanese, Chinese, Korean…) uses Enter to pick a word. Safari ends the composition
    // before that keydown, so there only keyCode 229 shows it.
    if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return;
    // Enter never adds a line: it sends, or does nothing while there's nothing to send.
    event.preventDefault();
    send();
  };

  return (
    <form
      data-hiwar="composer"
      data-status={status}
      dir={dir}
      lang={locale}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className={cn(
        '@container flex flex-col gap-3 rounded-2xl border border-input bg-card p-3 text-foreground',
        'has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-[3px] has-[textarea:focus-visible]:ring-ring/50',
        className,
      )}
    >
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        // Follows the text as it is typed; while empty, the UI's direction (for the placeholder).
        dir={detectDirection(value, dir)}
        rows={1}
        placeholder={label}
        aria-label={label}
        aria-describedby={streaming ? undefined : hintId}
        enterKeyHint="send"
        autoFocus={autoFocus}
        className="field-sizing-content max-h-48 min-h-6 w-full resize-none bg-transparent px-1 text-start text-[15px] leading-6 outline-none placeholder:text-muted-foreground"
      />

      {/* As tall as the Stop pill in both states, so the box doesn't jump when Send becomes Stop. */}
      <div className="flex min-h-[38px] items-center justify-end gap-3">
        {streaming ? (
          <Button
            ref={keepFocusInComposer}
            type="button"
            variant="outline"
            onClick={stop}
            className="h-auto gap-2 rounded-full border-input bg-transparent px-3 py-2 text-[13px] leading-5 dark:bg-transparent"
          >
            <StopIcon className="size-3.5" />
            {strings.stop}
          </Button>
        ) : (
          <>
            {/* Keyboard help: hidden when the box is narrow (phones have no Shift+Enter anyway). */}
            <p id={hintId} className="hidden text-xs leading-4 text-muted-foreground @sm:block">
              {strings.enterToSend}
            </p>
            <Button
              ref={keepFocusInComposer}
              type="submit"
              size="icon"
              disabled={!text}
              aria-label={strings.send}
              className="size-[34px] rounded-full"
            >
              <ArrowUpIcon aria-hidden className="size-[18px]" />
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

/**
 * Grows the box with its text, up to its max height (then it scrolls). CSS `field-sizing: content`
 * does this where it is supported; elsewhere the box is measured after each change.
 */
function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string) {
  useLayoutEffect(() => {
    const textarea = ref.current;
    if (!textarea || supportsFieldSizing()) return;
    textarea.style.height = 'auto';
    if (textarea.scrollHeight > 0) textarea.style.height = `${textarea.scrollHeight}px`;
  }, [ref, value]);
}

function supportsFieldSizing(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('field-sizing', 'content');
}

/**
 * The Figma `icon/stop`: a filled 12 px square with 2 px corners on the 20 px icon grid.
 * lucide's `Square` is an outline that fills most of its grid, so this one is drawn here.
 */
function StopIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden {...props}>
      <rect x="4" y="4" width="12" height="12" rx="2" />
    </svg>
  );
}
