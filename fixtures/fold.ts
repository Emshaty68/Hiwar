import { readUIMessageStream, type UIMessage, type UIMessageChunk } from 'ai';

/**
 * Turns a fixture's chunks into the UIMessage that useChat would end up with, using the
 * AI SDK's own reader so stories and tests see exactly what the app sees.
 * `upTo` stops after that many chunks, giving a mid-stream snapshot (for "streaming" stories).
 * `from` is the message the chunks go on in, as a continuation does after an approval (T3.2):
 * its `start` chunk names that message's id, and what it adds lands in it.
 */
export async function fold(
  chunks: readonly UIMessageChunk[],
  options: { upTo?: number; from?: UIMessage } = {},
): Promise<UIMessage> {
  const list = options.upTo === undefined ? chunks : chunks.slice(0, options.upTo);
  const stream = new ReadableStream<UIMessageChunk>({
    start(controller) {
      for (const chunk of list) controller.enqueue(chunk);
      controller.close();
    },
  });

  let last: UIMessage | undefined;
  for await (const message of readUIMessageStream({ stream, ...(options.from && { message: options.from }) })) last = message;
  if (!last) throw new Error('fold: the chunks produced no message (is the first chunk "start"?)');
  return last;
}

/** The text of all text parts, with a blank line between parts (as in `Fixture.reply`). Handy in tests. */
export function textOf(message: UIMessage): string {
  return message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n\n');
}
