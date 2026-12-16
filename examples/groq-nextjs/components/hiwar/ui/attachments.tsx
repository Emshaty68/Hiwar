'use client';

import { FileTextIcon, TriangleAlertIcon, XIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { type AttachmentProblem, type AttachmentRules, checkFiles } from '../core/attachments';
import { formatFileSize } from '../core/format';
import { useHiwar } from './hiwar-provider';

/** A file waiting in the Composer: sendable, or turned away with the reason (T4.2). */
export interface PendingAttachment {
  id: string;
  file: File;
  problem?: AttachmentProblem;
  /** An object URL for an image that can be sent. Revoked when the file goes, and on unmount. */
  previewUrl?: string;
}

/**
 * The files waiting to be sent. `add` checks them against `rules` and keeps every one, so a
 * turned-away file stays on screen with its reason until it is removed. Object URLs for previews
 * are made here and revoked when the file goes (remove, clear) and when the component unmounts.
 */
export function useAttachments(rules: AttachmentRules) {
  const [items, setItems] = useState<PendingAttachment[]>([]);
  const urls = useRef(new Map<string, string>());
  const nextId = useRef(0);
  // The latest list, so that `add` can count what waits without being rebuilt on every change.
  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
  }, [items]);

  const revoke = useCallback((id: string) => {
    const url = urls.current.get(id);
    if (url === undefined) return;
    URL.revokeObjectURL(url);
    urls.current.delete(id);
  }, []);

  const add = useCallback(
    (files: readonly File[]) => {
      if (files.length === 0) return;
      const kept = latest.current.filter((item) => !item.problem).length;
      const added = checkFiles(files, kept, rules).map(({ file, problem }): PendingAttachment => {
        const id = `attachment-${nextId.current++}`;
        if (problem || !file.type.startsWith('image/')) return { id, file, ...(problem ? { problem } : {}) };
        const previewUrl = URL.createObjectURL(file);
        urls.current.set(id, previewUrl);
        return { id, file, previewUrl };
      });
      setItems((current) => [...current, ...added]);
    },
    [rules],
  );

  const remove = useCallback(
    (id: string) => {
      revoke(id);
      setItems((current) => current.filter((item) => item.id !== id));
    },
    [revoke],
  );

  const clear = useCallback(() => {
    for (const id of [...urls.current.keys()]) revoke(id);
    setItems([]);
  }, [revoke]);

  useEffect(() => {
    const held = urls.current;
    return () => {
      for (const url of held.values()) URL.revokeObjectURL(url);
      held.clear();
    };
  }, []);

  return { items, sendable: items.filter((item) => !item.problem).map((item) => item.file), add, remove, clear };
}

/**
 * The chips above the text box: a thumbnail for an image or a file icon, the name, then the size,
 * or in red the reason it can't be sent. Remove is a button with the file's name in its label.
 */
export function AttachmentList({
  items,
  rules,
  onRemove,
  className,
}: {
  items: readonly PendingAttachment[];
  rules: AttachmentRules;
  onRemove: (id: string) => void;
  className?: string;
}) {
  const { locale, numberingSystem, strings } = useHiwar();
  if (items.length === 0) return null;

  const reason = (problem: AttachmentProblem) =>
    problem === 'type' ? strings.unsupportedFileType : problem === 'size' ? strings.fileTooLarge(rules.maxBytes) : strings.tooManyFiles(rules.maxFiles);

  return (
    <ul aria-label={strings.attachments} data-hiwar="attachments" className={cn('flex flex-wrap gap-2', className)}>
      {items.map((item) => (
        <li
          key={item.id}
          data-hiwar="attachment"
          data-problem={item.problem}
          className={cn(
            'flex max-w-64 items-center gap-2 rounded-xl border p-1',
            item.problem ? 'border-destructive bg-destructive-soft' : 'border-input bg-muted',
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-card text-muted-foreground">
            {item.previewUrl ? (
              // A preview of the file itself: no description beyond the name beside it.
              // eslint-disable-next-line @next/next/no-img-element -- an object URL: next/image can't optimise it
              <img src={item.previewUrl} alt="" className="size-full object-cover" />
            ) : item.problem ? (
              <TriangleAlertIcon aria-hidden className="size-4 text-destructive" />
            ) : (
              <FileTextIcon aria-hidden className="size-4" />
            )}
          </span>
          <span className="flex min-w-0 flex-col">
            <bdi dir="auto" className="truncate text-[13px] font-medium leading-5 text-foreground">
              {item.file.name}
            </bdi>
            {item.problem ? (
              <span role="alert" className="text-xs leading-4 text-destructive">
                {reason(item.problem)}
              </span>
            ) : (
              <span className="text-xs leading-4 text-muted-foreground">{formatFileSize(locale, item.file.size, { numberingSystem })}</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={`${strings.removeAttachment}: ${item.file.name}`}
            className="ms-auto flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-card hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <XIcon aria-hidden className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
