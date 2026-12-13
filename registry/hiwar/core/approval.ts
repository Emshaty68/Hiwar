import type { HiwarMessage, HiwarToolPart } from './types';

/**
 * The tool calls of the latest message that wait for a person's yes or no (T5.1). Only the latest
 * message can be answered (Thread gives Approve and Reject to it alone), and a tool call that has
 * an answer already is not waiting. Empty when the latest message is a question.
 */
export function pendingApprovals(messages: readonly HiwarMessage[]): HiwarToolPart[] {
  const latest = messages.at(-1);
  if (!latest || latest.role !== 'assistant') return [];
  return latest.parts.filter(
    (part): part is HiwarToolPart => part.type === 'tool' && part.state === 'awaiting-approval' && part.approval?.decision === undefined,
  );
}

/** Is a request waiting? The Composer holds Send while one is (`Composer`'s `awaitingApproval`). */
export function hasPendingApproval(messages: readonly HiwarMessage[]): boolean {
  return pendingApprovals(messages).length > 0;
}
