import type { UIMessage } from 'ai';

/** Limits for the public live demo. The server enforces them: the browser is not trusted. */
export const MAX_BODY_CHARS = 64_000;
export const MAX_MESSAGES = 12;
export const MAX_MESSAGE_CHARS = 2_000;

export type ParsedMessages = { ok: true; messages: UIMessage[] } | { ok: false; reason: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/**
 * Turns the request body into the messages sent to the model, or says why it is refused.
 * Only plain text goes through: the roles, the text parts and an id are rebuilt from scratch, so a
 * client cannot add a `system` message, tool results, files or any other part to the conversation.
 * Only the latest MAX_MESSAGES are kept, and the last one must be the person's.
 */
export function parseMessages(body: unknown): ParsedMessages {
  if (!isRecord(body) || !Array.isArray(body.messages) || body.messages.length === 0) {
    return { ok: false, reason: 'No messages.' };
  }

  const messages: UIMessage[] = [];
  for (const raw of body.messages.slice(-MAX_MESSAGES) as unknown[]) {
    if (!isRecord(raw) || (raw.role !== 'user' && raw.role !== 'assistant') || !Array.isArray(raw.parts)) {
      return { ok: false, reason: 'A message is not valid.' };
    }
    const parts = raw.parts as unknown[];
    // An answer that failed or was stopped can have no text: it has nothing to say to the model.
    const text: string[] = [];
    for (const part of parts) {
      if (isRecord(part) && part.type === 'text' && typeof part.text === 'string') {
        text.push(part.text);
      } else if (raw.role === 'user') {
        return { ok: false, reason: 'Only text is accepted.' };
      }
    }
    const joined = text.join('');
    if (joined.length > MAX_MESSAGE_CHARS) return { ok: false, reason: 'A message is too long.' };
    if (joined.trim() === '') {
      if (raw.role === 'user') return { ok: false, reason: 'A message is empty.' };
      continue;
    }
    const id = typeof raw.id === 'string' && raw.id.length > 0 && raw.id.length <= 128 ? raw.id : `m${messages.length}`;
    messages.push({ id, role: raw.role, parts: [{ type: 'text', text: joined }] });
  }

  if (messages.at(-1)?.role !== 'user') return { ok: false, reason: 'The last message must be the person’s.' };
  return { ok: true, messages };
}
