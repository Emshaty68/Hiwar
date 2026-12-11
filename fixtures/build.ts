import type { UIMessageChunk } from 'ai';

/**
 * Builds fixture chunks that follow the UI message stream protocol
 * (node_modules/ai/docs/04-ai-sdk-ui/50-stream-protocol.mdx).
 *
 * Text and tool input are split into fixed-size deltas by code point (never inside a
 * surrogate pair), so a fixture always streams the same way.
 */

/** A text-only reply: start → start-step → text-start → text-delta… → text-end → finish-step → finish. */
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
    ...textChunks(textId, text, deltaSize),
    { type: 'finish-step' },
    { type: 'finish' },
  ];
}

/** One text part: text-start → text-delta… → text-end. */
export function textChunks(id: string, text: string, deltaSize = 6): UIMessageChunk[] {
  return [
    { type: 'text-start', id },
    ...splitIntoDeltas(text, deltaSize).map((delta): UIMessageChunk => ({ type: 'text-delta', id, delta })),
    { type: 'text-end', id },
  ];
}

/**
 * A tool call's input as a model streams it: tool-input-start → tool-input-delta… (the input's
 * JSON, in pieces) → tool-input-available. What follows (output, error or approval request)
 * is up to the fixture.
 */
export function toolInputChunks(options: {
  toolCallId: string;
  toolName: string;
  input: unknown;
  deltaSize?: number;
}): UIMessageChunk[] {
  const { toolCallId, toolName, input, deltaSize = 12 } = options;
  return [
    { type: 'tool-input-start', toolCallId, toolName },
    ...splitIntoDeltas(JSON.stringify(input), deltaSize).map(
      (inputTextDelta): UIMessageChunk => ({ type: 'tool-input-delta', toolCallId, inputTextDelta }),
    ),
    { type: 'tool-input-available', toolCallId, toolName, input },
  ];
}

export function splitIntoDeltas(text: string, size: number): string[] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`delta size must be a positive integer, got ${size}`);
  const codePoints = Array.from(text);
  const deltas: string[] = [];
  for (let i = 0; i < codePoints.length; i += size) deltas.push(codePoints.slice(i, i + size).join(''));
  return deltas;
}
