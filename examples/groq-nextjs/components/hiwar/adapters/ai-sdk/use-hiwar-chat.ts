import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, isToolUIPart, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from 'ai';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { HiwarChat } from '../../core/types';
import { toHiwar } from './to-hiwar';

/**
 * AI SDK adapter (docs/ARCHITECTURE.md §1, §3, D3): `useChat` in, `HiwarChat` out.
 * This folder is the only place that imports `ai` / `@ai-sdk/react` (lint-enforced).
 *
 * v7 names used (checked in node_modules/ai/docs, ai@7.0.185 / @ai-sdk/react@4.0.190):
 * - `throttle` (not v5's `experimental_throttle`) for update frequency
 * - `onFinish({ message, messages, isAbort, isError })` to mark stopped and failed replies, even
 *   ones that ended before their first chunk (then `message` isn't in `messages`); `onError(error)`,
 *   called just before it, for the error itself
 * - `sendMessage({ text, messageId })` replaces a message (edit), `regenerate({ messageId })` (retry)
 * - `addToolApprovalResponse({ id, approved, reason })` + `sendAutomaticallyWhen:
 *   lastAssistantMessageIsCompleteWithApprovalResponses` to continue after a decision. The
 *   continuation is a new request that carries the message with the decision in it and goes on in
 *   that same message: the server's `start` chunk must carry its id, or the reply shows twice (T3.2)
 */
export interface UseHiwarChatOptions {
  /** Chat endpoint. Default `/api/chat`. Works with any backend that sends the UI message stream (e.g. NestJS, D3). */
  api?: string;
  /** Chat id, to keep separate conversations apart. */
  id?: string;
  /** Minimum ms between re-renders while streaming. Default 50; 0 renders every chunk. */
  throttleMs?: number;
}

export function useHiwarChat(options: UseHiwarChatOptions = {}): HiwarChat {
  const { api = '/api/chat', id, throttleMs = 50 } = options;
  const [stoppedIds, setStoppedIds] = useState<ReadonlySet<string>>(() => new Set());
  // A reply stopped before its first chunk never joins useChat's list: onFinish gets a message
  // that isn't in it. Record it by the user message it answers; toHiwar shows it from there.
  const [stoppedBeforeStart, setStoppedBeforeStart] = useState<ReadonlySet<string>>(() => new Set());
  // Failed replies, recorded the same two ways with their error: useChat keeps only the latest
  // error and clears it with the next request, which made a failed reply look complete (T2.4).
  const [failed, setFailed] = useState<ReadonlyMap<string, Error | undefined>>(() => new Map());
  const [failedBeforeStart, setFailedBeforeStart] = useState<ReadonlyMap<string, Error | undefined>>(() => new Map());
  // When the person decided each approval, by approval id, on this device's clock. The AI SDK keeps no
  // time on a tool part, and a decision from before a reload has none: its card shows just "Approved" (T3.2).
  const [decidedAt, setDecidedAt] = useState<ReadonlyMap<string, string>>(() => new Map());
  // onFinish doesn't carry the error; onError, called just before it, does.
  const lastError = useRef<Error | undefined>(undefined);
  const transport = useMemo(() => new DefaultChatTransport({ api }), [api]);

  const chat = useChat({
    id,
    transport,
    throttle: throttleMs > 0 ? throttleMs : undefined,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onError: (error) => {
      lastError.current = error;
    },
    onFinish: ({ message, messages: current, isAbort, isError }) => {
      if (!isAbort && !isError) return;
      const error = lastError.current;
      lastError.current = undefined;
      const answered = current.at(-1);
      if (current.some((m) => m.id === message.id)) {
        if (isAbort) setStoppedIds((prev) => new Set(prev).add(message.id));
        else setFailed((prev) => new Map(prev).set(message.id, error));
      } else if (answered?.role === 'user') {
        if (isAbort) setStoppedBeforeStart((prev) => new Set(prev).add(answered.id));
        else setFailedBeforeStart((prev) => new Map(prev).set(answered.id, error));
      }
    },
  });

  const messages = useMemo(
    () =>
      toHiwar(chat.messages, {
        status: chat.status,
        error: chat.error,
        stoppedIds,
        stoppedBeforeStart,
        failed,
        failedBeforeStart,
        decidedAt,
      }),
    [chat.messages, chat.status, chat.error, stoppedIds, stoppedBeforeStart, failed, failedBeforeStart, decidedAt],
  );

  // A reply that is about to be replaced is no longer stopped or failed. Without this, a retried
  // reply keeps the old mark whenever the server reuses the message id (our replay route did until T1.7).
  const forgetEndings = useCallback((replaced: readonly UIMessage[]) => {
    const ids = new Set(replaced.map((m) => m.id));
    setStoppedIds((prev) => without(prev, ids));
    setStoppedBeforeStart((prev) => without(prev, ids));
    setFailed((prev) => without(prev, ids));
    setFailedBeforeStart((prev) => without(prev, ids));
  }, []);

  const { messages: uiMessages, sendMessage, stop, regenerate, addToolApprovalResponse } = chat;
  const status: HiwarChat['status'] =
    chat.status === 'submitted' || chat.status === 'streaming' ? 'streaming' : chat.status === 'error' ? 'error' : 'idle';

  // The person's answer to an approval (T3.2): when they gave it, and the answer itself, which the SDK
  // follows with the rest of the reply (sendAutomaticallyWhen). Only a pending approval takes one. An id
  // that is unknown or already answered does nothing, and neither does one the server decides itself:
  // the SDK would accept an answer to that, but its docs say to answer manual approvals only.
  const decide = useCallback(
    (approvalId: string, approved: boolean, reason?: string) => {
      const reply = uiMessages.find((message) => message.parts.some((part) => isPendingApproval(part, approvalId)));
      if (!reply) return;
      // The time of the press, read here: React runs an updater later, at render. And kept from the first
      // answer: a second one for the same approval can't move it.
      const at = new Date().toISOString();
      setDecidedAt((prev) => (prev.has(approvalId) ? prev : new Map(prev).set(approvalId, at)));
      // The rest of the reply goes on in this same message, so it is no longer stopped or failed.
      forgetEndings([reply]);
      void addToolApprovalResponse({ id: approvalId, approved, ...(reason ? { reason } : {}) });
    },
    [uiMessages, forgetEndings, addToolApprovalResponse],
  );

  return useMemo<HiwarChat>(
    () => ({
      messages,
      status,
      // A message of only files has no text part: an empty one would reach the model as an empty paragraph.
      send: (text, files) => {
        const list = files?.length ? toFileList(files) : undefined;
        if (text) void sendMessage({ text, ...(list ? { files: list } : {}) });
        else if (list) void sendMessage({ files: list });
      },
      stop: () => void stop(),
      retry: (messageId) => {
        let target = messageId;
        if (messageId !== undefined && !uiMessages.some((m) => m.id === messageId)) {
          // An empty reply from toHiwar isn't in useChat's list: retry from the user message
          // it answers, which regenerate() keeps and sends again.
          const index = messages.findIndex((m) => m.id === messageId);
          if (index < 1) return;
          target = messages[index - 1]!.id;
        }
        // Mirrors regenerate(): from target onwards, or just the last message.
        const from = target === undefined ? uiMessages.length - 1 : uiMessages.findIndex((m) => m.id === target);
        forgetEndings(from >= 0 ? uiMessages.slice(from) : []);
        void regenerate(target === undefined ? undefined : { messageId: target });
      },
      edit: (messageId, text) => {
        const from = uiMessages.findIndex((m) => m.id === messageId);
        if (from >= 0) forgetEndings(uiMessages.slice(from));
        void sendMessage({ text, messageId });
      },
      approve: (approvalId) => decide(approvalId, true),
      reject: (approvalId, reason) => decide(approvalId, false, reason),
    }),
    [messages, status, uiMessages, forgetEndings, decide, sendMessage, stop, regenerate],
  );
}

/** A tool part that still waits for the person's answer to `approvalId`: not answered, not the server's own. */
function isPendingApproval(part: UIMessage['parts'][number], approvalId: string): boolean {
  return (
    isToolUIPart(part) && part.state === 'approval-requested' && part.approval.id === approvalId && !part.approval.isAutomatic
  );
}

/** `entries` without `ids`; the same object when nothing changes, so React skips the re-render. */
function without<T extends ReadonlySet<string> | ReadonlyMap<string, unknown>>(entries: T, ids: ReadonlySet<string>): T {
  if (![...ids].some((id) => entries.has(id))) return entries;
  const next = entries instanceof Map ? new Map(entries) : new Set(entries as ReadonlySet<string>);
  for (const id of ids) next.delete(id);
  return next as unknown as T;
}

/** `sendMessage` takes a FileList; build one from File[] (browser-only: the Composer's attachments, T4.2). */
function toFileList(files: File[]): FileList {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  return transfer.files;
}
