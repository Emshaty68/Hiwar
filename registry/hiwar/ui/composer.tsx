'use client';

import { ArrowUpIcon, PaperclipIcon } from 'lucide-react';
import {
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type SVGProps,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { type AttachmentRules, DEFAULT_ACCEPT, DEFAULT_MAX_BYTES, DEFAULT_MAX_FILES } from '../core/attachments';
import { detectDirection } from '../core/direction';
import type { HiwarChat } from '../core/types';
import { AttachmentList, useAttachments } from './attachments';
import { useHiwar } from './hiwar-provider';
import { useAutoGrow } from './use-auto-grow';
import { type EnterToSend, isSendKey, useEnterToSend } from './use-enter-to-send';

/**
 * The message box (T1.6). It grows with its text up to eight lines, takes the direction of what
 * is typed (majority of letters, the same rule as the messages: ARCHITECTURE.md §5), sends on
 * Enter and adds a line on Shift+Enter, and never sends while an IME is composing. On a touch screen
 * Enter adds a line and only the Send button sends (`enterToSend`, T4.3). While a reply
 * streams, Send becomes Stop.
 *
 * Attachments (T4.2), when `attachments` is on: a paperclip button, paste and drag-and-drop add files
 * as chips above the text, each checked for type, size and count. A file that is turned away stays
 * as a red chip with its reason until it is removed, and is never sent. A message may be only files.
 * The kit checks and previews; uploading is the app's job (AUDIT M9).
 */
export interface ComposerProps {
  /** `HiwarChat.status`. While `streaming`, Send becomes Stop and Enter doesn't send. */
  status: HiwarChat['status'];
  /**
   * Gets the text without leading or trailing whitespace (empty for a message of only files), then
   * the files that passed their checks, when there are any; the box then empties itself.
   */
  onSend: (text: string, files?: File[]) => void;
  /**
   * Turns attachments on: `true` for the defaults (images, PDF and text, 4 MB each, 5 files), or the
   * rules to use. Off by default.
   */
  attachments?: boolean | Partial<AttachmentRules>;
  /** Stops the reply that is streaming. */
  onStop: () => void;
  /**
   * Whether Enter sends. `'auto'` (default): yes, except on a touch screen, where there is no Shift+Enter
   * and Enter adds a line, so only Send sends. Without Enter-to-send, Ctrl+Enter or Cmd+Enter still sends.
   */
  enterToSend?: EnterToSend;
  /**
   * An approval request is waiting for an answer (`hasPendingApproval(messages)`). Typing still works, but
   * Send and Enter are held, and a line says why: a new question would leave the request without its
   * buttons (T5.1).
   */
  awaitingApproval?: boolean;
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

export function Composer({
  status,
  onSend,
  onStop,
  enterToSend: enterOption = 'auto',
  awaitingApproval = false,
  attachments: attachmentOption = false,
  defaultValue = '',
  placeholder,
  autoFocus,
  className,
}: ComposerProps) {
  const { dir, locale, strings } = useHiwar();
  const [value, setValue] = useState(defaultValue);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // dragenter and dragleave also fire for the box's children: count them to know when the drag leaves.
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const composing = useRef(false);
  const sentAt = useRef(Number.NEGATIVE_INFINITY);
  const hintId = useId();
  const enterToSend = useEnterToSend(enterOption);
  const streaming = status === 'streaming';
  const text = value.trim();
  const label = placeholder ?? strings.composerPlaceholder;

  const enabled = attachmentOption !== false;
  const custom = typeof attachmentOption === 'object' ? attachmentOption : undefined;
  const acceptKey = (custom?.accept ?? DEFAULT_ACCEPT).join(',');
  const maxBytes = custom?.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxFiles = custom?.maxFiles ?? DEFAULT_MAX_FILES;
  const rules = useMemo<AttachmentRules>(() => ({ accept: acceptKey ? acceptKey.split(',') : [], maxBytes, maxFiles }), [acceptKey, maxBytes, maxFiles]);
  const files = useAttachments(rules);
  const sendable = enabled ? files.sendable : [];

  useAutoGrow(textareaRef, value);

  const send = () => {
    if (streaming || awaitingApproval || (!text && sendable.length === 0)) return;
    if (sendable.length > 0) onSend(text, sendable);
    else onSend(text);
    setValue('');
    files.clear();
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

  const onPickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    files.add(Array.from(event.target.files ?? []));
    // Choosing the same file again must fire a change.
    event.target.value = '';
  };

  // A file on the clipboard (a screenshot) is attached; text that comes with it is pasted as usual.
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!enabled || event.clipboardData.files.length === 0) return;
    files.add(Array.from(event.clipboardData.files));
    if (!event.clipboardData.types.includes('text/plain')) event.preventDefault();
  };

  const carriesFiles = (event: DragEvent) => enabled && event.dataTransfer.types.includes('Files');
  const onDragEnter = (event: DragEvent) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth.current++;
    setDragging(true);
  };
  const onDragOver = (event: DragEvent) => {
    // Without this the browser doesn't allow a drop here.
    if (carriesFiles(event)) event.preventDefault();
  };
  const onDragLeave = (event: DragEvent) => {
    if (!carriesFiles(event)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const onDrop = (event: DragEvent) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    files.add(Array.from(event.dataTransfer.files));
    textareaRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isSendKey(event, enterToSend)) return;
    // An IME (Japanese, Chinese, Korean…) uses Enter to pick a word. Safari ends the composition
    // before that keydown, so there only keyCode 229 shows it.
    if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return;
    // With Enter-to-send on, Enter never adds a line: it sends, or does nothing while there's nothing to send.
    event.preventDefault();
    send();
  };

  return (
    <form
      data-hiwar="composer"
      data-status={status}
      data-dragging={dragging || undefined}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      dir={dir}
      lang={locale}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className={cn(
        '@container flex flex-col gap-3 rounded-2xl border border-input bg-card p-3 text-foreground',
        'has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-[3px] has-[textarea:focus-visible]:ring-ring/50',
        'data-[dragging=true]:border-dashed data-[dragging=true]:border-ring data-[dragging=true]:bg-accent',
        className,
      )}
    >
      {enabled && (
        <AttachmentList
          items={files.items}
          rules={rules}
          onRemove={(id) => {
            files.remove(id);
            // The chip that had focus is gone: keep focus in the box, not on <body>.
            textareaRef.current?.focus();
          }}
        />
      )}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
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
        aria-describedby={streaming || (!enterToSend && !awaitingApproval) ? undefined : hintId}
        enterKeyHint={enterToSend ? 'send' : 'enter'}
        autoFocus={autoFocus}
        className="field-sizing-content max-h-48 min-h-6 w-full resize-none bg-transparent px-1 text-start text-[15px] leading-6 outline-none placeholder:text-muted-foreground"
      />

      {/* As tall as the Stop pill in both states, so the box doesn't jump when Send becomes Stop. */}
      <div className="flex min-h-[38px] items-center justify-end gap-3">
        {enabled && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              hidden
              accept={rules.accept.join(',')}
              onChange={onPickFiles}
              data-hiwar="file-input"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={strings.attach}
              onClick={() => fileInputRef.current?.click()}
              className="me-auto size-[34px] rounded-full text-muted-foreground"
            >
              <PaperclipIcon aria-hidden className="size-[18px]" />
            </Button>
          </>
        )}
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
            {/* Keyboard help: hidden when the box is narrow, and when Enter doesn't send. */}
            {awaitingApproval ? (
              <p id={hintId} data-hiwar="composer-hold" className="min-w-0 text-xs leading-4 text-muted-foreground">
                {strings.answerApprovalFirst}
              </p>
            ) : (
              enterToSend && (
                <p id={hintId} className="hidden text-xs leading-4 text-muted-foreground @sm:block">
                  {strings.enterToSend}
                </p>
              )
            )}
            <Button
              ref={keepFocusInComposer}
              type="submit"
              size="icon"
              disabled={awaitingApproval || (!text && sendable.length === 0)}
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
