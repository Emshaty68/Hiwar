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
 * a second reply with the first one's id would also take its state, such as "stopped" (T1.7). A
 * request for approval gets that random part on its id as well (`<approval id>-<random>`): the SDK
 * answers the first request it finds by id, so two replies of one scenario need two ids (T3.2).
 * Two things are read from the request body. The `trigger`: a retry (`regenerate-message`) replays
 * the fixture's `retry` when it has one, so ar-error's retry succeeds (T2.4). And the last message:
 * the answer to an approval request (T3.2) comes back as the assistant message that asked, with its
 * tool part answered, and the fixture's `continuation` for that answer replays under that message's
 * own id. The AI SDK adds a continuation to the message it continues by id: under a new id the whole
 * reply would show twice. Aborting the request cancels the stream (stop() in the UI).
 */
const MAX_DELAY_MS = 2000;
/** The longest message id taken back from a client. The SDK's own are 16 characters, ours about 30. */
const MAX_ID_LENGTH = 128;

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

  const body = await readBody(request);
  const answer = approvalAnswer(body);
  const continuation = answer && fixture.continuation?.[answer.approved ? 'approved' : 'rejected'];
  // A continuation goes on in the message that asked; every other reply is a message of its own.
  const token = generateId();
  const messageId = answer && continuation ? answer.messageId : `msg-${fixture.id}-${token}`;
  const replay = continuation ?? ((isRetry(body) && fixture.retry) || fixture);
  const chunks = replay.chunks.map((chunk) => {
    if (chunk.type === 'start') return { ...chunk, messageId };
    // The same scenario asked twice would ask twice with one id, and the SDK answers the first it finds
    // by id: the second request's buttons would answer the first one's. A real server's ids are unique.
    if (chunk.type === 'tool-approval-request') return { ...chunk, approvalId: `${chunk.approvalId}-${token}` };
    return chunk;
  });

  return createUIMessageStreamResponse({
    stream: simulateReadableStream({ chunks, initialDelayInMs: delay, chunkDelayInMs: delay }),
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The JSON body, or nothing: no body, or one that is not JSON, gets a plain replay. */
async function readBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/** Whether useChat asks for a reply again (`regenerate`): the body's `trigger` says so. */
function isRetry(body: unknown): boolean {
  return isRecord(body) && body.trigger === 'regenerate-message';
}

/**
 * The person's answer to an approval request, when the body is the AI SDK's continuation of it: a
 * `submit-message` whose last message is the assistant's, with a tool part (`tool-<name>` or
 * `dynamic-tool`) in state `approval-responded` and the decision in `approval.approved`. Anything
 * else, such as a message that is not one, an id that is not a sensible one or a part that is not
 * answered, is not an answer: the route then replays the fixture itself.
 */
function approvalAnswer(body: unknown): { messageId: string; approved: boolean } | undefined {
  if (!isRecord(body) || body.trigger !== 'submit-message' || !Array.isArray(body.messages)) return undefined;
  const last: unknown = body.messages.at(-1);
  if (!isRecord(last) || last.role !== 'assistant' || !Array.isArray(last.parts)) return undefined;
  const { id } = last;
  if (typeof id !== 'string' || id.length === 0 || id.length > MAX_ID_LENGTH) return undefined;

  for (const part of last.parts as unknown[]) {
    if (!isRecord(part) || part.state !== 'approval-responded') continue;
    if (typeof part.type !== 'string' || !(part.type === 'dynamic-tool' || part.type.startsWith('tool-'))) continue;
    if (isRecord(part.approval) && typeof part.approval.approved === 'boolean') {
      return { messageId: id, approved: part.approval.approved };
    }
  }
  return undefined;
}
