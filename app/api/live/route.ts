import { createGroq } from '@ai-sdk/groq';
import { APICallError, convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream } from 'ai';
import { MAX_BODY_CHARS, parseMessages } from './messages';

/**
 * The live demo's endpoint: the demo page's UI → `useHiwarChat` → this route → a Groq model.
 * It speaks the same AI SDK UI message stream as the replay route at /api/chat, so the adapter needs
 * nothing new. Everything that matters for a public endpoint is decided here, on the server:
 * the model (never taken from the request), the size of the conversation and of the reply, and what
 * the person sees when something fails. GROQ_API_KEY is read here only and never leaves the server.
 */
const DEFAULT_MODEL = 'openai/gpt-oss-20b';
/** The longest reply, in tokens: enough for a few paragraphs, little enough to keep a public demo cheap. */
const MAX_OUTPUT_TOKENS = 1024;

const SYSTEM = [
  'You are a helpful assistant in a chat demo. Answer exactly what the person asks.',
  'Answer in the language the person writes in (Arabic or English). Keep answers short and clear, and use Markdown (lists, tables, code blocks) when it helps.',
  'Mention Hiwar only if asked: it is an Arabic-first React UI library for chat interfaces, not a model or a backend, and this reply comes from a Groq model through the AI SDK.',
].join(' ');

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return Response.json({ error: 'The live demo is not set up.' }, { status: 503 });

  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return Response.json({ error: 'The request is too large.' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: 'The request is not valid.' }, { status: 400 });
  }
  const parsed = parseMessages(body);
  if (!parsed.ok) return Response.json({ error: parsed.reason }, { status: 400 });

  const groq = createGroq({ apiKey });
  const result = streamText({
    model: groq(process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL),
    system: SYSTEM,
    messages: await convertToModelMessages(parsed.messages),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    abortSignal: request.signal,
    // A busy provider (429) is shown at once; the person presses Retry. Waiting on backoff would hold the request open.
    maxRetries: 0,
  });

  return createUIMessageStreamResponse({
    // The model's reasoning stays on the server: Hiwar shows the answer only.
    stream: toUIMessageStream({ stream: result.stream, sendReasoning: false, onError: userMessageFor }),
  });
}

/**
 * What the person sees when the provider fails. Only a fixed sentence goes out: the provider's own
 * text can carry request details. The status code is the one thing logged, for the person who runs the demo.
 */
function userMessageFor(error: unknown): string {
  const status = APICallError.isInstance(error) ? error.statusCode : undefined;
  console.error('Live demo: the provider failed', status === undefined ? 'without a status' : `with status ${status}`);
  return status === 429
    ? 'The live demo is busy right now. Try again in a moment.'
    : 'The live demo could not answer. Try again in a moment.';
}
