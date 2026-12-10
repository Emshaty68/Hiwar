import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from 'ai';
import { useCallback, useMemo, useState } from 'react';
import type { HiwarChat } from '../../core/types';
import { toHiwar } from './to-hiwar';

/**
 * AI SDK adapter (docs/ARCHITECTURE.md §1, §3, D3): `useChat` in, `HiwarChat` out.
 * This folder is the only place that imports `ai` / `@ai-sdk/react` (lint-enforced).
 *
 * v7 names used (checked in node_modules/ai/docs, ai@7.0.185 / @ai-sdk/react@4.0.190):
 * - `throttle` (not v5's `experimental_throttle`) for update frequency
 * - `onFinish({ message, messages, isAbort })` to mark stopped replies, even ones stopped before
 *   their first chunk (then `message` isn't in `messages`)
 * - `sendMessage({ text, messageId })` replaces a message (edit), `regenerate({ messageId })` (retry)
 * - `addToolApprovalResponse({ id, approved, reason })` + `sendAutomaticallyWhen:
 *   lastAssistantMessageIsCompleteWithApprovalResponses` to continue after a decision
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
  const transport = useMemo(() => new DefaultChatTransport({ api }), [api]);

  const chat = useChat({
    id,
    transport,
    throttle: throttleMs > 0 ? throttleMs : undefined,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: ({ message, messages: current, isAbort }) => {
      if (!isAbort) return;
      if (current.some((m) => m.id === message.id)) {
        setStoppedIds((prev) => new Set(prev).add(message.id));
        return;
      }
      const answered = current.at(-1);
      if (answered?.role === 'user') setStoppedBeforeStart((prev) => new Set(prev).add(answered.id));
    },
  });

  const messages = useMemo(
    () => toHiwar(chat.messages, { status: chat.status, error: chat.error, stoppedIds, stoppedBeforeStart }),
    [chat.messages, chat.status, chat.error, stoppedIds, stoppedBeforeStart],
  );

  // A reply that is about to be replaced is no longer "stopped". Without this, a retried reply
  // stays "stopped" whenever the server reuses the message id (our replay route did until T1.7).
  const forgetStopped = useCallback((replaced: readonly UIMessage[]) => {
    const ids = new Set(replaced.map((m) => m.id));
    setStoppedIds((prev) => without(prev, ids));
    setStoppedBeforeStart((prev) => without(prev, ids));
  }, []);

  const { messages: uiMessages, sendMessage, stop, regenerate, addToolApprovalResponse } = chat;
  const status: HiwarChat['status'] =
    chat.status === 'submitted' || chat.status === 'streaming' ? 'streaming' : chat.status === 'error' ? 'error' : 'idle';

  return useMemo<HiwarChat>(
    () => ({
      messages,
      status,
      send: (text, files) => void sendMessage({ text, ...(files?.length ? { files: toFileList(files) } : {}) }),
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
        forgetStopped(from >= 0 ? uiMessages.slice(from) : []);
        void regenerate(target === undefined ? undefined : { messageId: target });
      },
      edit: (messageId, text) => {
        const from = uiMessages.findIndex((m) => m.id === messageId);
        if (from >= 0) forgetStopped(uiMessages.slice(from));
        void sendMessage({ text, messageId });
      },
      approve: (approvalId) => void addToolApprovalResponse({ id: approvalId, approved: true }),
      reject: (approvalId, reason) =>
        void addToolApprovalResponse({ id: approvalId, approved: false, ...(reason ? { reason } : {}) }),
    }),
    [messages, status, uiMessages, forgetStopped, sendMessage, stop, regenerate, addToolApprovalResponse],
  );
}

/** `set` without `ids`; the same set when nothing changes, so React skips the re-render. */
function without(set: ReadonlySet<string>, ids: ReadonlySet<string>): ReadonlySet<string> {
  if (![...ids].some((id) => set.has(id))) return set;
  const next = new Set(set);
  for (const id of ids) next.delete(id);
  return next;
}

/** `sendMessage` takes a FileList; build one from File[] (browser-only, T4.2 adds the UI). */
function toFileList(files: File[]): FileList {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  return transfer.files;
}
