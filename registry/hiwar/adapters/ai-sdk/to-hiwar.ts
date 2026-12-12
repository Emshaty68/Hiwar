import type { ChatStatus, UIMessage } from 'ai';
import type { Approval, HiwarMessage, HiwarPart, HiwarStatus, ToolState } from '../../core/types';

/**
 * AI SDK v7 `UIMessage[]` → Hiwar's `HiwarMessage[]` (docs/ARCHITECTURE.md §3–4).
 * Pure function, so the whole mapping is unit-testable without React or a network.
 *
 * Names verified against node_modules/ai/docs and the typings (ai@7.0.185):
 * tool parts are `tool-<name>` or `dynamic-tool`; states input-streaming, input-available,
 * approval-requested, approval-responded, output-available, output-error, output-denied.
 */
export interface ToHiwarOptions {
  /** `useChat().status`. */
  status: ChatStatus;
  /** `useChat().error`, shown on the reply that failed when status is `error`. */
  error?: Error;
  /** Assistant messages the user stopped (from `onFinish({ isAbort })`). */
  stoppedIds?: ReadonlySet<string>;
  /**
   * Replies the user stopped before their first chunk, by the id of the user message they
   * answer. useChat never adds a message for such a reply, so the hook records it this way.
   */
  stoppedBeforeStart?: ReadonlySet<string>;
  /**
   * Assistant messages whose request failed (from `onFinish({ isError })`), with the error.
   * useChat forgets its error with the next request; these replies stay failed (T2.4).
   */
  failed?: ReadonlyMap<string, Error | undefined>;
  /** Replies that failed before their first chunk, by the id of the user message they answer. */
  failedBeforeStart?: ReadonlyMap<string, Error | undefined>;
  /**
   * When the person decided each approval, as ISO 8601 text by approval id. The AI SDK keeps no
   * time on a tool part, so the hook records it, on this device, when `approve` or `reject` is
   * called (T3.2). An approval decided before a reload has none, and shows no time.
   */
  decidedAt?: ReadonlyMap<string, string>;
}

/** Parts Hiwar intentionally doesn't render in v1 (ARCHITECTURE.md §4). */
const IGNORED_PART_TYPES = new Set(['step-start', 'reasoning', 'reasoning-file', 'custom']);

/**
 * Every reply has an assistant message, even one with no chunk yet. useChat adds a reply's
 * message only with its first chunk, so for a reply that is still waiting for it, was stopped
 * before it, or failed before it, toHiwar adds an empty message after the user's (T1.5).
 */
export function toHiwar(messages: readonly UIMessage[], options: ToHiwarOptions): HiwarMessage[] {
  const { status, error, stoppedIds, stoppedBeforeStart, failed, failedBeforeStart, decidedAt } = options;
  const last = messages.at(-1);
  const result: HiwarMessage[] = [];

  messages.forEach((message, index) => {
    if (message.role === 'system') return;

    const isLast = message === last;
    let messageStatus: HiwarStatus = 'complete';
    let messageError = error;
    if (message.role === 'assistant') {
      if (stoppedIds?.has(message.id)) messageStatus = 'stopped';
      else if (isLast && (status === 'streaming' || status === 'submitted')) messageStatus = 'streaming';
      else if (failed?.has(message.id)) {
        messageStatus = 'error';
        messageError = failed.get(message.id);
      } else if (isLast && status === 'error') messageStatus = 'error';
    }

    result.push({
      id: message.id,
      role: message.role,
      status: messageStatus,
      parts: toParts(message, decidedAt),
      ...(messageStatus === 'error' && { error: toError(messageError) }),
    });

    if (message.role === 'user' && messages[index + 1]?.role !== 'assistant') {
      const reply = emptyReply(isLast, status, error, {
        stopped: stoppedBeforeStart?.has(message.id) ?? false,
        failed: failedBeforeStart?.has(message.id) ?? false,
        error: failedBeforeStart?.get(message.id),
      });
      if (reply) {
        result.push({
          id: `${message.id}-reply`,
          role: 'assistant',
          status: reply.status,
          parts: [],
          ...(reply.status === 'error' && { error: toError(reply.error) }),
        });
      }
    }
  });
  return result;
}

/**
 * The reply to a user message that has no assistant message after it, if it has one: the current
 * request decides for the last message, so a retry shows as waiting straight away; an earlier
 * reply shows how it ended, if it was stopped or failed before its first chunk.
 */
function emptyReply(
  isLast: boolean,
  status: ChatStatus,
  chatError: Error | undefined,
  ended: { stopped: boolean; failed: boolean; error: Error | undefined },
): { status: HiwarStatus; error?: Error } | undefined {
  if (isLast && (status === 'submitted' || status === 'streaming')) return { status: 'streaming' };
  if (isLast && status === 'error') return { status: 'error', error: chatError };
  if (ended.stopped) return { status: 'stopped' };
  if (ended.failed) return { status: 'error', error: ended.error };
  return undefined;
}

function toError(error: Error | undefined): NonNullable<HiwarMessage['error']> {
  return { message: error?.message ?? 'Unknown error', retryable: true };
}

function toParts(message: UIMessage, decidedAt: ReadonlyMap<string, string> | undefined): HiwarPart[] {
  const parts: HiwarPart[] = [];
  let sourceIndex = 0;
  let fileIndex = 0;

  for (const part of message.parts) {
    if (part.type === 'text') {
      parts.push({ type: 'text', text: part.text });
    } else if (part.type === 'source-url') {
      sourceIndex++;
      parts.push({ type: 'source', index: sourceIndex, id: part.sourceId, title: part.title ?? part.url, url: part.url });
    } else if (part.type === 'source-document') {
      sourceIndex++;
      parts.push({ type: 'source', index: sourceIndex, id: part.sourceId, title: part.title });
    } else if (part.type === 'file') {
      parts.push({
        type: 'file',
        id: `${message.id}-file-${fileIndex++}`,
        name: part.filename ?? 'file',
        mediaType: part.mediaType,
        url: part.url,
      });
    } else if (part.type === 'dynamic-tool' || part.type.startsWith('tool-')) {
      parts.push(toToolPart(part as ToolLikePart, decidedAt));
    } else if (!IGNORED_PART_TYPES.has(part.type) && !part.type.startsWith('data-')) {
      if (process.env.NODE_ENV === 'development') {
        console.debug(`[hiwar] toHiwar: dropped unknown part type "${part.type}"`);
      }
    }
  }
  return parts;
}

/** The fields Hiwar reads from both `tool-<name>` and `dynamic-tool` parts. */
interface ToolLikePart {
  type: string;
  toolName?: string;
  toolCallId: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  approval?: { id: string; approved?: boolean; reason?: string; requestReason?: string; isAutomatic?: boolean };
}

function toToolPart(part: ToolLikePart, decidedAt: ReadonlyMap<string, string> | undefined): HiwarPart {
  const name = part.type === 'dynamic-tool' ? (part.toolName ?? 'tool') : part.type.slice('tool-'.length);
  // An approval the server decides by itself is the server's business, not the person's: nobody is
  // asked, so there is no approval to give (and so no ApprovalCard), and the call is just running.
  // A card that shows what the server decided is later work.
  const automatic = part.approval?.isAutomatic === true;
  const approval = part.approval && !automatic ? toApproval(part.approval, decidedAt) : undefined;
  return {
    type: 'tool',
    id: part.toolCallId,
    name,
    state: toToolState(part.state, part.approval?.approved, automatic),
    ...(part.input !== undefined && { input: part.input }),
    ...(part.output !== undefined && { output: part.output }),
    ...(part.errorText !== undefined && { errorText: part.errorText }),
    ...(approval && { approval }),
  };
}

function toToolState(state: string, approved: boolean | undefined, automatic: boolean): ToolState {
  switch (state) {
    case 'input-streaming':
      return 'input-streaming';
    case 'input-available':
      return 'running';
    case 'approval-requested':
      // The person decides, unless the server does: then there is nothing to wait for from them.
      return automatic ? 'running' : 'awaiting-approval';
    case 'approval-responded':
      // Approved → the tool runs next; rejected → shown as denied until the server confirms.
      return approved ? 'running' : 'denied';
    case 'output-available':
      return 'done';
    case 'output-error':
      return 'error';
    case 'output-denied':
      return 'denied';
    default:
      return 'running';
  }
}

function toApproval(a: NonNullable<ToolLikePart['approval']>, decidedAt: ReadonlyMap<string, string> | undefined): Approval {
  // A time only for a decision: the hook records it when the person decides, never before.
  const at = a.approved !== undefined ? decidedAt?.get(a.id) : undefined;
  return {
    id: a.id,
    ...(a.requestReason !== undefined && { requestReason: a.requestReason }),
    ...(a.approved !== undefined && { decision: a.approved ? 'approved' : 'rejected' }),
    ...(a.reason !== undefined && { reason: a.reason }),
    ...(at !== undefined && { decidedAt: at }),
  };
}
