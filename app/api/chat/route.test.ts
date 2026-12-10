// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fixtures, scenarioIds } from '@/fixtures';
import { POST } from './route';

function post(query: string) {
  return POST(new Request(`http://localhost/api/chat${query}`, { method: 'POST', body: JSON.stringify({ messages: [] }) }));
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
    expect(rest).toEqual(fixtureRest);
  });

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
