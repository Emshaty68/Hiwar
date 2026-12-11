import { createUIMessageStreamResponse, generateId, simulateReadableStream } from 'ai';
import { getFixture, scenarioIds } from '@/fixtures';

/**
 * Demo and e2e chat endpoint: replays a scripted fixture as an AI SDK UI message stream
 * (D9: no live model in 0.1–0.3). `useChat` talks to it like a real backend.
 *
 *   POST /api/chat?scenario=ar-basic          → streams the fixture
 *   POST /api/chat?scenario=ar-basic&delay=40 → 40 ms before each chunk (for watching it stream)
 *
 * Each reply gets its own message id, `msg-<scenario>-<random>`. Chat UIs track replies by id:
 * a second reply with the first one's id would also take its state, such as "stopped" (T1.7).
 * Of the request body only `trigger` is read: a retry (`regenerate-message`) replays the fixture's
 * `retry` when it has one, so ar-error's retry succeeds (T2.4). T3.2 reads the messages too, for
 * approval continuations. Aborting the request cancels the stream (stop() in the UI).
 */
const MAX_DELAY_MS = 2000;

export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const scenario = url.searchParams.get('scenario') ?? '';
  const fixture = getFixture(scenario);
  if (!fixture) {
    return Response.json({ error: `Unknown scenario "${scenario}"`, scenarios: scenarioIds }, { status: 400 });
  }

  const delayParam = url.searchParams.get('delay');
  const delay = delayParam === null ? 0 : Number(delayParam);
  if (!Number.isInteger(delay) || delay < 0 || delay > MAX_DELAY_MS) {
    return Response.json({ error: `"delay" must be a whole number of milliseconds from 0 to ${MAX_DELAY_MS}` }, { status: 400 });
  }

  const replay = ((await isRetry(request)) && fixture.retry) || fixture;
  const messageId = `msg-${fixture.id}-${generateId()}`;
  const chunks = replay.chunks.map((chunk) => (chunk.type === 'start' ? { ...chunk, messageId } : chunk));

  return createUIMessageStreamResponse({
    stream: simulateReadableStream({ chunks, initialDelayInMs: delay, chunkDelayInMs: delay }),
  });
}

/** Whether useChat asks for a reply again (`regenerate`): the body's `trigger` says so. */
async function isRetry(request: Request): Promise<boolean> {
  try {
    const body: unknown = await request.json();
    return typeof body === 'object' && body !== null && 'trigger' in body && body.trigger === 'regenerate-message';
  } catch {
    return false; // no body, or not JSON: a plain replay
  }
}
