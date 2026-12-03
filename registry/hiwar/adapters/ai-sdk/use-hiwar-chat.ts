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
 * - `onFinish({ message, isAbort })` to mark stopped replies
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
  const transport = useMemo(() => new DefaultChatTransport({ api }), [api]);

  const chat = useChat({
    id,
    transport,
    throttle: throttleMs > 0 ? throttleMs : undefined,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: ({ message, isAbort }) => {
      if (isAbort) setStoppedIds((prev) => new Set(prev).add(message.id));
    },
  });

  const messages = useMemo(
    () => toHiwar(chat.messages, { status: chat.status, error: chat.error, stoppedIds }),
    [chat.messages, chat.status, chat.error, stoppedIds],
  );

  // A reply that is about to be replaced is no longer "stopped". Without this, a retried reply
  // stays "stopped" whenever the server reuses the message id (our replay route does).
  const forgetStopped = useCallback((replaced: readonly UIMessage[]) => {
    setStoppedIds((prev) => {
      if (!replaced.some((m) => prev.has(m.id))) return prev;
      const next = new Set(prev);
      for (const m of replaced) next.delete(m.id);
      return next;
    });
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
        // Mirrors regenerate(): from messageId onwards, or just the last message if it is a reply.
        const from = messageId ? uiMessages.findIndex((m) => m.id === messageId) : uiMessages.length - 1;
        const replaced = from >= 0 ? uiMessages.slice(from) : [];
        forgetStopped(replaced.filter((m) => m.role === 'assistant'));
        void regenerate(messageId ? { messageId } : undefined);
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

/** `sendMessage` takes a FileList; build one from File[] (browser-only, T4.2 adds the UI). */
function toFileList(files: File[]): FileList {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  return transfer.files;
}
