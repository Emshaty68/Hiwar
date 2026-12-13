'use client';

import { FileTextIcon, PencilIcon } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { detectDirection } from '../core/direction';
import type { HiwarFilePart, HiwarMessage, HiwarPart } from '../core/types';
import { useHiwar } from './hiwar-provider';
import { useAutoGrow } from './use-auto-grow';
import { isSendKey, useEnterToSend } from './use-enter-to-send';

/**
 * The user's own message (T1.5): a bubble on the end side, with the smaller corner (the "tail")
 * at the bottom on that side. With `onEdit` it has an Edit button under it (T4.1). Pressing it
 * swaps the bubble for a box with the text in it, Cancel and Send: Send hands the new text to
 * `onEdit`, and the caller drops everything after this message and asks for a new reply.
 *
 * Files the person attached (T4.2) show above the bubble: an image as a thumbnail, any other file as
 * a chip with its name. A message with files has no Edit: sending an edit keeps only text, so it
 * would drop them without a word.
 */
export interface UserMessageProps {
  message: HiwarMessage;
  /**
   * Sends the edited text in place of this message. Edit shows only when this is given and the
   * message has text; a box that is open closes when this goes away (a reply has started).
   */
  onEdit?: (messageId: string, text: string) => void;
  className?: string;
}

export function UserMessage({ message, onEdit, className }: UserMessageProps) {
  const { dir, strings } = useHiwar();
  const texts = textsOf(message.parts);
  const files = message.parts.filter((part): part is HiwarFilePart => part.type === 'file');
  const canEdit = onEdit !== undefined && texts.length > 0 && files.length === 0;
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const focusEditButton = useRef(false);

  // Adjusted while rendering, not in an effect: the box is gone in the same commit as its Send button.
  if (editing && !canEdit) setEditing(false);

  // Cancel and Escape give focus back to the button that opened the box, which comes back with it.
  useEffect(() => {
    if (editing || !focusEditButton.current) return;
    focusEditButton.current = false;
    editButton.current?.focus();
  }, [editing]);

  return (
    <div
      data-hiwar="message"
      data-role="user"
      data-status={message.status}
      className={cn('flex flex-col items-end gap-1', className)}
    >
      {editing ? (
        <MessageEditor
          // The message's own paragraphs, apart: sending replaces them all with the one text.
          initial={texts.join('\n\n')}
          onCancel={() => {
            focusEditButton.current = true;
            setEditing(false);
          }}
          onSend={(text) => {
            setEditing(false);
            onEdit?.(message.id, text);
          }}
        />
      ) : (
        <>
          {files.length > 0 && (
            <ul data-hiwar="message-files" className="flex max-w-[80%] flex-wrap justify-end gap-2">
              {files.map((file) => (
                <li key={file.id}>
                  <FileView file={file} />
                </li>
              ))}
            </ul>
          )}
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
          {canEdit && (
            <Button
              ref={editButton}
              type="button"
              variant="ghost"
              size="icon"
              aria-label={strings.edit}
              onClick={() => setEditing(true)}
              className="text-muted-foreground"
            >
              <PencilIcon aria-hidden />
            </Button>
          )}
        </>
      )}
    </div>
  );
}

/**
 * The box a message is edited in: the Composer's look, with Cancel and Send under the text. It
 * opens focused with the caret at the end. Enter sends and Shift+Enter adds a line; Escape cancels;
 * neither acts while an input method is composing. Send waits for text that is not empty and not
 * what the message already says: asking for the same reply again is Retry.
 */
function MessageEditor({
  initial,
  onCancel,
  onSend,
}: {
  initial: string;
  onCancel: () => void;
  onSend: (text: string) => void;
}) {
  const { dir, strings } = useHiwar();
  const [draft, setDraft] = useState(initial);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const enterToSend = useEnterToSend();
  const text = draft.trim();
  const changed = text !== '' && text !== initial.trim();

  useAutoGrow(textareaRef, draft);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }, []);

  const send = () => {
    if (changed) onSend(text);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // An input method uses Enter to pick a word and Escape to drop one. Safari ends the composition
    // before that keydown, so there only keyCode 229 shows it.
    if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    } else if (isSendKey(event, enterToSend)) {
      event.preventDefault();
      send();
    }
  };

  return (
    <div
      role="group"
      aria-label={strings.editMessage}
      data-hiwar="message-editor"
      className={cn(
        'flex w-full flex-col gap-3 rounded-2xl border border-input bg-card p-3 text-foreground',
        'has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-[3px] has-[textarea:focus-visible]:ring-ring/50',
      )}
    >
      <textarea
        ref={textareaRef}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        // Follows the text as it is typed, like the Composer's box.
        dir={detectDirection(draft, dir)}
        rows={1}
        aria-label={strings.editMessage}
        enterKeyHint={enterToSend ? 'send' : 'enter'}
        className="field-sizing-content max-h-48 min-h-6 w-full resize-none bg-transparent px-1 text-start text-[15px] leading-6 outline-none"
      />
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} className="rounded-full">
          {strings.cancel}
        </Button>
        <Button type="button" disabled={!changed} onClick={send} className="rounded-full">
          {strings.send}
        </Button>
      </div>
    </div>
  );
}

function textsOf(parts: readonly HiwarPart[]): string[] {
  return parts.flatMap((part) => (part.type === 'text' && part.text.trim() ? [part.text] : []));
}

/** Only these can be an `img` source: the file's own bytes, a blob, or a web address. Nothing that runs. */
const IMAGE_URL = /^(data:image\/|blob:|https?:\/\/)/i;

function FileView({ file }: { file: HiwarFilePart }) {
  if (file.url && file.mediaType.startsWith('image/') && IMAGE_URL.test(file.url)) {
    // eslint-disable-next-line @next/next/no-img-element -- the file the person attached: a data URL or a blob
    return <img src={file.url} alt={file.name} className="max-h-48 max-w-full rounded-2xl border border-input object-cover" />;
  }
  return (
    <span className="flex max-w-64 items-center gap-2 rounded-xl border border-input bg-muted px-3 py-2 text-[13px] leading-5 text-foreground">
      <FileTextIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <bdi dir="auto" className="truncate">
        {file.name}
      </bdi>
    </span>
  );
}
