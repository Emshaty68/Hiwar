import { createGroq } from '@ai-sdk/groq';
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from 'ai';

// The model is chosen here, on the server, never by the browser. Ids change over time: see https://console.groq.com/docs/models
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
const MAX_MESSAGES = 12; // the latest messages are sent to the model
const MAX_CHARS = 2000; // per message
const MAX_OUTPUT_TOKENS = 1024;

export async function POST(request: Request) {
  // The key is read here only: this file runs on the server, so the browser never sees it.
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return Response.json({ error: 'Set GROQ_API_KEY in .env.local, then restart the dev server.' }, { status: 503 });

  const body: unknown = await request.json().catch(() => null);
  const messages = toTextMessages(body);
  if (!messages) return Response.json({ error: 'Send { messages } with plain text, 2000 characters at most each.' }, { status: 400 });

  const result = streamText({
    model: createGroq({ apiKey })(MODEL),
    messages: await convertToModelMessages(messages),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    abortSignal: request.signal,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendReasoning: false,
      // What the person sees when Groq fails (a rate limit, a bad model id, ...): never the provider's own text.
      onError: () => 'The model could not answer. Try again in a moment.',
    }),
  });
}

/** The latest messages as plain text, or null when the body is not what useHiwarChat sends. Anything but text is dropped. */
function toTextMessages(body: unknown): UIMessage[] | null {
  const list = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(list) || list.length === 0) return null;

  const out: UIMessage[] = [];
  for (const item of list.slice(-MAX_MESSAGES) as { id?: unknown; role?: unknown; parts?: unknown }[]) {
    if ((item?.role !== 'user' && item?.role !== 'assistant') || !Array.isArray(item.parts)) return null;
    const text = (item.parts as { type?: unknown; text?: unknown }[])
      .filter((part) => part?.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text as string)
      .join('');
    if (text.length > MAX_CHARS) return null;
    if (text.trim()) out.push({ id: typeof item.id === 'string' ? item.id : `m${out.length}`, role: item.role, parts: [{ type: 'text', text }] });
  }
  return out.at(-1)?.role === 'user' ? out : null;
}
