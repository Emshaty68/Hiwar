import type { UIMessageChunk } from 'ai';

/**
 * Builds the chunk sequence for a text-only reply, following the UI message stream protocol
 * (node_modules/ai/docs/04-ai-sdk-ui/50-stream-protocol.mdx):
 * start → start-step → text-start → text-delta… → text-end → finish-step → finish.
 *
 * Text is split into fixed-size deltas by code point (never inside a surrogate pair),
 * so a fixture always streams the same way.
 */
export function textReplyChunks(options: {
  messageId: string;
  text: string;
  textId?: string;
  deltaSize?: number;
}): UIMessageChunk[] {
  const { messageId, text, textId = 'text-1', deltaSize = 6 } = options;
  return [
    { type: 'start', messageId },
    { type: 'start-step' },
    { type: 'text-start', id: textId },
    ...splitIntoDeltas(text, deltaSize).map((delta): UIMessageChunk => ({ type: 'text-delta', id: textId, delta })),
    { type: 'text-end', id: textId },
    { type: 'finish-step' },
    { type: 'finish' },
  ];
}

export function splitIntoDeltas(text: string, size: number): string[] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`delta size must be a positive integer, got ${size}`);
  const codePoints = Array.from(text);
  const deltas: string[] = [];
  for (let i = 0; i < codePoints.length; i += size) deltas.push(codePoints.slice(i, i + size).join(''));
  return deltas;
}
