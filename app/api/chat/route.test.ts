// @vitest-environment node
import type { UIMessageChunk } from 'ai';
import { describe, expect, it } from 'vitest';
import { fixtures, scenarioIds } from '@/fixtures';
import { POST } from './route';

function post(query: string, body: string = JSON.stringify({ messages: [], trigger: 'submit-message' })) {
  return POST(new Request(`http://localhost/api/chat${query}`, { method: 'POST', body }));
}

/** What useChat sends to ask for a reply again (`regenerate`). */
const retryBody = JSON.stringify({ messages: [], trigger: 'regenerate-message', messageId: 'msg-1' });

/**
 * What useChat sends after the person answers an approval request (T3.2): a `submit-message` whose
 * last message is the assistant message that asked, with its tool part answered. The options bend it
 * into the odd bodies a client could send.
 */
function answerBody(
  options: { approved?: unknown; messageId?: unknown; role?: string; trigger?: string; partType?: string; state?: string } = {},
): string {
  const { approved = true, messageId = 'msg-ar-approval-Ab12', role = 'assistant', trigger = 'submit-message' } = options;
  const { partType = 'tool-deleteDrafts', state = 'approval-responded' } = options;
  return JSON.stringify({
    id: 'chat-1',
    trigger,
    messageId,
    messages: [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'سؤال' }] },
      {
        id: messageId,
        role,
        parts: [
          { type: 'text', text: 'نص', state: 'done' },
          { type: partType, toolCallId: 'call-delete-1', state, input: { draftIds: [] }, approval: { id: 'approval-delete-1', approved } },
        ],
      },
    ],
  });
}

/** Parses an SSE body into its `data:` payloads. */
async function sseData(response: Response): Promise<string[]> {
  const body = await response.text();
  return body
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => line.slice('data: '.length));
}

/** The message id in a replay's first chunk (`start`). */
const messageIdOf = (data: string[]) => (JSON.parse(data[0]!) as { messageId: string }).messageId;

/** A replay with its message id replaced by a placeholder, so two replays can be compared. */
const withPlaceholderId = (data: string[]) => data.map((d) => d.replaceAll(messageIdOf(data), '<id>'));

/** The random part of a reply's message id, `msg-<scenario>-<random>`. */
const tokenOf = (messageId: string, scenario: string) => messageId.slice(`msg-${scenario}-`.length);

/** A fixture's chunks as the route sends them: a request for approval has the reply's token on its id. */
const asReplayed = (chunks: readonly UIMessageChunk[], token: string) =>
  chunks.map((chunk) => (chunk.type === 'tool-approval-request' ? { ...chunk, approvalId: `${chunk.approvalId}-${token}` } : chunk));

describe('POST /api/chat', () => {
  it.each(scenarioIds)('replays %s as a UI message stream', async (id) => {
    const response = await post(`?scenario=${id}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/text\/event-stream/);
    expect(response.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1');

    const data = await sseData(response);
    expect(data.at(-1)).toBe('[DONE]');
    const [start, ...rest] = data.slice(0, -1).map((d) => JSON.parse(d));
    const [fixtureStart, ...fixtureRest] = fixtures[id].chunks;
    expect(start).toEqual({ ...fixtureStart, messageId: expect.stringMatching(new RegExp(`^msg-${id}-[A-Za-z0-9]+$`)) });
    expect(rest).toEqual(asReplayed(fixtureRest, tokenOf(start.messageId, id)));
  });

  it('replays ar-error’s own retry, which succeeds, when useChat asks for the reply again', async () => {
    const data = await sseData(await post('?scenario=ar-error', retryBody));
    const [start, ...rest] = data.slice(0, -1).map((d) => JSON.parse(d));
    const [, ...retryRest] = fixtures['ar-error'].retry!.chunks;
    expect(start).toEqual({ type: 'start', messageId: expect.stringMatching(/^msg-ar-error-[A-Za-z0-9]+$/) });
    expect(rest).toEqual(retryRest);
  });

  it.each([
    ['a retry of a fixture without one', '?scenario=ar-basic', retryBody],
    ['a body that is not JSON', '?scenario=ar-error', 'not json'],
    ['an empty body', '?scenario=ar-error', ''],
  ])('replays the fixture itself for %s', async (_case, query, body) => {
    const id = new URLSearchParams(query).get('scenario') as keyof typeof fixtures;
    const data = await sseData(await post(query, body));
    expect(data.slice(1, -1).map((d) => JSON.parse(d))).toEqual(fixtures[id].chunks.slice(1));
  });

  describe('an answer to an approval request (T3.2)', () => {
    it.each([
      ['ar-approval', true],
      ['ar-approval', false],
      ['en-approval', true],
      ['en-approval', false],
    ] as const)('%s, answered %s: replays the fixture’s continuation, in the message that asked', async (id, approved) => {
      const messageId = `msg-${id}-Ab12`;
      const data = await sseData(await post(`?scenario=${id}`, answerBody({ approved, messageId })));
      const [start, ...rest] = data.slice(0, -1).map((d) => JSON.parse(d));
      const [, ...expected] = fixtures[id].continuation![approved ? 'approved' : 'rejected'].chunks;
      // The SDK adds the continuation to the message it continues by this id: another would show the reply twice.
      expect(start).toEqual({ type: 'start', messageId });
      expect(rest).toEqual(expected);
    });

    it('takes a dynamic tool’s answer the same way', async () => {
      const data = await sseData(await post('?scenario=ar-approval', answerBody({ approved: false, partType: 'dynamic-tool' })));
      expect(data.slice(1, -1).map((d) => JSON.parse(d))).toEqual(fixtures['ar-approval'].continuation!.rejected.chunks.slice(1));
    });

    it.each([
      ['it asks for a retry', { trigger: 'regenerate-message' }],
      ['the trigger is not a submit', { trigger: 'resume-stream' }],
      ['the last message is not the assistant’s', { role: 'user' }],
      ['the tool part is not answered yet', { state: 'approval-requested' }],
      ['the answered part is not a tool part', { partType: 'text' }],
      ['the decision is not a yes or a no', { approved: 'yes' }],
      ['the message id is empty', { messageId: '' }],
      ['the message id is not a string', { messageId: 42 }],
      ['the message id is longer than any the SDK or the route makes', { messageId: 'x'.repeat(129) }],
    ])('replays the fixture itself, under a new id, when %s', async (_case, options) => {
      const data = await sseData(await post('?scenario=ar-approval', answerBody(options)));
      const [start, ...rest] = data.slice(0, -1).map((d) => JSON.parse(d));
      expect(start).toEqual({ type: 'start', messageId: expect.stringMatching(/^msg-ar-approval-[A-Za-z0-9]+$/) });
      expect(rest).toEqual(asReplayed(fixtures['ar-approval'].chunks.slice(1), tokenOf(start.messageId, 'ar-approval')));
    });

    it('replays a fixture that has no continuation as it is, whatever the body says', async () => {
      const data = await sseData(await post('?scenario=ar-tool', answerBody()));
      const [start, ...rest] = data.slice(0, -1).map((d) => JSON.parse(d));
      expect(start).toEqual({ type: 'start', messageId: expect.stringMatching(/^msg-ar-tool-[A-Za-z0-9]+$/) });
      expect(rest).toEqual(fixtures['ar-tool'].chunks.slice(1));
    });

    it('takes the id from the last message, and the decision from its first answered tool part', async () => {
      // The last message's own part says no. Before it come a finished call, which is not an answer, and
      // another answered part that says yes: that one is first, and decides.
      const body = JSON.parse(answerBody({ approved: false, messageId: 'msg-ar-approval-Last' })) as { messages: { parts: unknown[] }[] };
      body.messages.at(-1)!.parts.unshift(
        { type: 'tool-finished', state: 'output-available', approval: { id: 'a', approved: false } },
        { type: 'tool-first', state: 'approval-responded', approval: { id: 'b', approved: true } },
      );
      const data = await sseData(await post('?scenario=ar-approval', JSON.stringify(body)));
      expect(JSON.parse(data[0]!)).toEqual({ type: 'start', messageId: 'msg-ar-approval-Last' });
      expect(data.slice(1, -1).map((d) => JSON.parse(d))).toEqual(fixtures['ar-approval'].continuation!.approved.chunks.slice(1));
    });
  });

  it.each(['ar-approval', 'en-approval'] as const)(
    '%s: each reply asks with an approval id of its own, so a second ask never answers the first',
    async (id) => {
      const replies = await Promise.all([1, 2].map(async () => sseData(await post(`?scenario=${id}`))));
      const asked = replies.map((data) => {
        // The last data line is [DONE], which is not JSON.
        const request = data.slice(0, -1).map((d) => JSON.parse(d) as UIMessageChunk).find((chunk) => chunk.type === 'tool-approval-request');
        return (request as Extract<UIMessageChunk, { type: 'tool-approval-request' }>).approvalId;
      });
      const original = fixtures[id].chunks.find((chunk) => chunk.type === 'tool-approval-request') as Extract<UIMessageChunk, { type: 'tool-approval-request' }>;

      expect(new Set(asked).size).toBe(2);
      // The fixture's own id, then the reply's token: the same one that ends its message id.
      replies.forEach((data, index) => {
        expect(asked[index]).toBe(`${original.approvalId}-${tokenOf(messageIdOf(data), id)}`);
      });
    },
  );

  it('gives each reply its own message id', async () => {
    const replies = await Promise.all([1, 2, 3].map(async () => sseData(await post('?scenario=ar-basic'))));
    expect(new Set(replies.map(messageIdOf)).size).toBe(3);
  });

  it('replays the same chunks every time, with or without a delay; only the message id changes', async () => {
    const a = await sseData(await post('?scenario=ar-code'));
    const b = await sseData(await post('?scenario=ar-code'));
    const slow = await sseData(await post('?scenario=ar-code&delay=1'));
    expect(withPlaceholderId(b)).toEqual(withPlaceholderId(a));
    expect(withPlaceholderId(slow)).toEqual(withPlaceholderId(a));
  });

  it.each([
    ['missing scenario', ''],
    ['unknown scenario', '?scenario=nope'],
    ['prototype key', '?scenario=__proto__'],
  ])('rejects a %s with 400', async (_case, query) => {
    const response = await post(query);
    expect(response.status).toBe(400);
    const json = (await response.json()) as { error: string; scenarios: string[] };
    expect(json.error).toMatch(/Unknown scenario/);
    expect(json.scenarios).toEqual(scenarioIds);
  });

  it.each(['-1', '1.5', 'abc', '2001'])('rejects delay=%s with 400', async (delay) => {
    const response = await post(`?scenario=ar-basic&delay=${delay}`);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toMatch(/delay/);
  });

  it('lets the client cancel the stream mid-way (what stop() does)', async () => {
    const response = await post('?scenario=ar-basic&delay=50');
    const reader = response.body!.getReader();
    const first = await reader.read();
    expect(first.done).toBe(false);
    await reader.cancel();
    const after = await reader.read();
    expect(after.done).toBe(true);
  });
});
