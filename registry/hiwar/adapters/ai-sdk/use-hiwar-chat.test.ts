import { act, configure, getConfig, renderHook, waitFor } from '@testing-library/react';
import { createUIMessageStreamResponse, simulateReadableStream, type UIMessageChunk } from 'ai';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtures, getFixture } from '@/fixtures';
import { textChunks } from '@/fixtures/build';
import { useHiwarChat } from './use-hiwar-chat';

/**
 * A whole fixture streams in 0.3–0.9 s here (a render per chunk, as `throttleMs` is 0) and has
 * taken 1.1 s on a busy machine, past `waitFor`'s default of 1 s (T2.4). Waits get 3 s: under
 * the 5 s test limit, so a real failure still reports its own assertion.
 */
const defaultWait = getConfig().asyncUtilTimeout;
beforeAll(() => configure({ asyncUtilTimeout: 3000 }));
afterAll(() => configure({ asyncUtilTimeout: defaultWait }));

/**
 * Drives the real useChat → DefaultChatTransport → SSE parsing path. Only `fetch` is faked:
 * it answers like /api/chat, replaying the fixture named in `?scenario=` with an optional delay.
 */
let requests: { url: string; body: { trigger?: string; messageId?: string; messages: { id: string; role: string }[] } }[] = [];

/**
 * Replies for `?scenario=scripted`, one per request, for flows no fixture covers: chunks that end,
 * or a stream that stays open (`openStream`), so a test can stop the reply where it stands.
 */
let scripted: (UIMessageChunk[] | ReadableStream<UIMessageChunk>)[] = [];

/** A reply that sends `chunks` and then waits, with no end, until the client stops it. */
const openStream = (chunks: UIMessageChunk[]) =>
  new ReadableStream<UIMessageChunk>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
    },
  });

/** For the next request only: wait this long before its first chunk (to stop before any text arrives). */
let slowStartMs = 0;
/** For the next request only: answer 500, as a server that fails before any reply. */
let failNext = false;

beforeEach(() => {
  requests = [];
  scripted = [];
  slowStartMs = 0;
  failNext = false;
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    requests.push({ url: url.toString(), body: JSON.parse(String(init?.body ?? '{}')) });
    const firstChunkDelay = slowStartMs;
    slowStartMs = 0;
    if (failNext) {
      failNext = false;
      return new Response('upstream model unavailable', { status: 500 });
    }
    if (url.searchParams.get('scenario') === 'scripted') {
      const next = scripted.shift() ?? [];
      return createUIMessageStreamResponse({ stream: Array.isArray(next) ? simulateReadableStream({ chunks: next }) : next });
    }
    const fixture = getFixture(url.searchParams.get('scenario') ?? '');
    if (!fixture) return new Response('unknown scenario', { status: 400 });
    const delay = Number(url.searchParams.get('delay') ?? 0);
    return createUIMessageStreamResponse({
      stream: simulateReadableStream({
        chunks: fixture.chunks,
        initialDelayInMs: firstChunkDelay || delay,
        chunkDelayInMs: delay,
      }),
    });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const textOf = (parts: { type: string; text?: string }[]) => parts.map((p) => (p.type === 'text' ? p.text : '')).join('');
const roles = (messages: { role: string; status: string }[]) => messages.map((m) => `${m.role}:${m.status}`);
/** A fixture's chunks under another message id, so two replies in one test don't share an id. */
const withId = (chunks: UIMessageChunk[], messageId: string): UIMessageChunk[] =>
  chunks.map((chunk) => (chunk.type === 'start' ? { ...chunk, messageId } : chunk));
const ERROR_TEXT = 'The model stopped responding (upstream timeout).';

/** jsdom has no DataTransfer, which the adapter uses to make the FileList `sendMessage` takes. */
class FakeDataTransfer {
  private list: File[] = [];
  items = { add: (file: File) => void this.list.push(file) };
  /** The SDK checks `instanceof FileList` and then reads it as an array. */
  get files() {
    const files = this.list;
    const list = Object.create(FileList.prototype) as FileList;
    Object.defineProperty(list, 'length', { value: files.length });
    Object.defineProperty(list, Symbol.iterator, { value: () => files[Symbol.iterator]() });
    files.forEach((file, index) => {
      Object.defineProperty(list, index, { value: file });
    });
    return list;
  }
}

describe('useHiwarChat', () => {
  beforeEach(() => {
    vi.stubGlobal('DataTransfer', FakeDataTransfer);
  });

  it('sends files with the text, as data URLs, and they come back as file parts of the user message', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-basic', throttleMs: 0 }));
    const photo = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });
    act(() => result.current.send('what is this?', [photo]));
    // Reading the files takes a moment, during which the chat is still idle.
    await waitFor(() => expect(result.current.messages).toHaveLength(2));
    await waitFor(() => expect(result.current.status).toBe('idle'));
    const [u] = result.current.messages;
    expect(u!.parts.map((p) => p.type)).toEqual(['file', 'text']);
    expect(u!.parts[0]).toMatchObject({ type: 'file', name: 'photo.png', mediaType: 'image/png', url: 'data:image/png;base64,AQID' });
    expect((requests[0]!.body.messages[0] as unknown as { parts: { type: string }[] }).parts.map((p) => p.type)).toEqual(['file', 'text']);
  });

  it('sends a message of only files without an empty text part', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-basic', throttleMs: 0 }));
    act(() => result.current.send('', [new File(['x'], 'a.txt', { type: 'text/plain' })]));
    await waitFor(() => expect(result.current.messages).toHaveLength(2));
    await waitFor(() => expect(result.current.status).toBe('idle'));
    expect(result.current.messages[0]!.parts.map((p) => p.type)).toEqual(['file']);
  });

  it('sends nothing for no text and no files', () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-basic', throttleMs: 0 }));
    act(() => result.current.send('', []));
    expect(requests).toHaveLength(0);
  });

  it('sends a message and streams the reply to completion', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-basic', throttleMs: 0 }));
    expect(result.current.status).toBe('idle');

    act(() => result.current.send('ما هي دالة التنظيف؟'));
    await waitFor(() => expect(result.current.messages).toHaveLength(2));
    await waitFor(() => expect(result.current.status).toBe('idle'));

    const [u, a] = result.current.messages;
    expect(u).toMatchObject({ role: 'user', status: 'complete' });
    expect(textOf(u!.parts)).toBe('ما هي دالة التنظيف؟');
    expect(a).toMatchObject({ id: 'msg-ar-basic', role: 'assistant', status: 'complete' });
    expect(textOf(a!.parts)).toBe(fixtures['ar-basic'].reply);
    expect(requests).toHaveLength(1);
    expect(requests[0]!.body.messages.map((m) => m.role)).toEqual(['user']);
  });

  it('marks a reply "stopped" when the user stops it, keeping the partial text', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-code&delay=15', throttleMs: 0 }));

    act(() => result.current.send('مثال؟'));
    await waitFor(() => expect(textOf(result.current.messages[1]?.parts ?? []).length).toBeGreaterThan(10));
    expect(result.current.status).toBe('streaming');
    expect(result.current.messages[1]!.status).toBe('streaming');

    act(() => result.current.stop());
    await waitFor(() => expect(result.current.messages[1]!.status).toBe('stopped'));

    expect(result.current.status).toBe('idle');
    const partial = textOf(result.current.messages[1]!.parts);
    expect(partial.length).toBeLessThan(fixtures['ar-code'].reply.length);
    expect(fixtures['ar-code'].reply.startsWith(partial)).toBe(true);
  });

  it('retries the last reply with a new request', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=en-basic', throttleMs: 0 }));
    act(() => result.current.send('What is cleanup?'));
    await waitFor(() => expect(result.current.messages[1]?.status).toBe('complete'));

    act(() => result.current.retry());
    await waitFor(() => expect(requests).toHaveLength(2));
    await waitFor(() => expect(result.current.status).toBe('idle'));
    expect(result.current.messages).toHaveLength(2);
    expect(textOf(result.current.messages[1]!.parts)).toBe(fixtures['en-basic'].reply);
  });

  it('edits a user message: replaces it and drops everything after it', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-basic', throttleMs: 0 }));
    act(() => result.current.send('سؤال أول'));
    await waitFor(() => expect(result.current.messages[1]?.status).toBe('complete'));
    const userId = result.current.messages[0]!.id;

    act(() => result.current.edit(userId, 'سؤال معدّل'));
    await waitFor(() => expect(requests).toHaveLength(2));
    await waitFor(() => expect(result.current.status).toBe('idle'));

    expect(result.current.messages).toHaveLength(2);
    expect(textOf(result.current.messages[0]!.parts)).toBe('سؤال معدّل');
    expect(requests[1]!.body.messages).toHaveLength(1);
  });

  it('retrying a stopped reply clears "stopped", even when the server reuses the message id', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-code&delay=15', throttleMs: 0 }));
    act(() => result.current.send('مثال؟'));
    await waitFor(() => expect(textOf(result.current.messages[1]?.parts ?? []).length).toBeGreaterThan(10));
    act(() => result.current.stop());
    await waitFor(() => expect(result.current.messages[1]!.status).toBe('stopped'));

    act(() => result.current.retry());
    await waitFor(() => expect(requests).toHaveLength(2));
    await waitFor(() => expect(result.current.status).toBe('streaming'));
    await waitFor(() => expect(result.current.messages[1]?.status).toBe('streaming'));
    await waitFor(() => expect(result.current.status).toBe('idle'), { timeout: 5000 });

    expect(result.current.messages[1]!.status).toBe('complete');
    expect(textOf(result.current.messages[1]!.parts)).toBe(fixtures['ar-code'].reply);
  });

  it('editing the question before a stopped reply clears "stopped" on the new reply', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-code&delay=15', throttleMs: 0 }));
    act(() => result.current.send('مثال؟'));
    await waitFor(() => expect(textOf(result.current.messages[1]?.parts ?? []).length).toBeGreaterThan(10));
    act(() => result.current.stop());
    await waitFor(() => expect(result.current.messages[1]!.status).toBe('stopped'));

    act(() => result.current.edit(result.current.messages[0]!.id, 'مثال آخر؟'));
    await waitFor(() => expect(requests).toHaveLength(2));
    await waitFor(() => expect(result.current.status).toBe('streaming'));
    await waitFor(() => expect(result.current.status).toBe('idle'), { timeout: 5000 });

    expect(result.current.messages[1]!.status).toBe('complete');
  });

  describe('approvals (T3.2)', () => {
    const call = { toolCallId: 'call-1' };
    /** A reply that asks for approval to send a message, and ends there, as the AI SDK's stream does. */
    const asking = (messageId: string, request: { isAutomatic?: boolean } = {}): UIMessageChunk[] => [
      { type: 'start', messageId },
      { type: 'start-step' },
      { type: 'tool-input-available', ...call, toolName: 'send_outreach', input: { to: 'sara' }, dynamic: true },
      { type: 'tool-approval-request', ...call, approvalId: 'ap-1', ...request },
      { type: 'finish-step' },
      { type: 'finish' },
    ];
    /** The rest of the reply once the answer is in: the call's result or its denial, then a sentence. */
    const continuing = (messageId: string, approved: boolean): UIMessageChunk[] => [
      { type: 'start', messageId },
      approved
        ? { type: 'tool-output-available', ...call, output: { sent: true }, dynamic: true }
        : { type: 'tool-output-denied', ...call },
      { type: 'start-step' },
      ...textChunks('text-1', approved ? 'Sent.' : 'Not sent.'),
      { type: 'finish-step' },
      { type: 'finish' },
    ];
    /** The chunks of `asking`, up to the request: where a reply can be cut off with the card still waiting. */
    const upToTheRequest = (messageId: string) => asking(messageId).slice(0, 4);

    const setup = () => {
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=scripted', throttleMs: 0 }));
      /** The call, in the reply to the question. */
      const tool = () => result.current.messages[1]?.parts.find((part) => part.type === 'tool');
      return { result, tool };
    };
    /** Time for the SDK's own work, queued behind an answer, to happen if it is going to. */
    const letTheSdkRun = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

    it.each([
      ['approve', true, 'done', 'Sent.'],
      ['reject', false, 'denied', 'Not sent.'],
    ] as const)('%s answers the request, notes when, and the reply goes on in the message that asked', async (action, approved, finalState, closing) => {
      // Only the clock is faked: the streams and waitFor keep their real timers.
      vi.useFakeTimers({ toFake: ['Date'] });
      scripted.push(asking('msg-approval'), continuing('msg-approval', approved));
      const { result, tool } = setup();

      act(() => result.current.send('أرسل الرسالة'));
      await waitFor(() => expect(tool()).toMatchObject({ state: 'awaiting-approval', approval: { id: 'ap-1' } }));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(requests).toHaveLength(1);
      // Asked, not decided: no decision and no time yet.
      expect(tool()).not.toHaveProperty('approval.decidedAt');

      vi.setSystemTime(new Date('2026-12-12T14:14:00Z'));
      act(() => (action === 'approve' ? result.current.approve('ap-1') : result.current.reject('ap-1', 'مدينة خاطئة')));

      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(tool()).toMatchObject({ state: finalState }));
      await waitFor(() => expect(result.current.status).toBe('idle'));

      // The reply went on in the message that asked: there is no second one, and the call keeps its answer.
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:complete']);
      expect(result.current.messages[1]!.id).toBe('msg-approval');
      expect(textOf(result.current.messages[1]!.parts)).toBe(closing);
      expect(tool()).toMatchObject({
        approval: {
          id: 'ap-1',
          decision: approved ? 'approved' : 'rejected',
          decidedAt: '2026-12-12T14:14:00.000Z',
          ...(approved ? {} : { reason: 'مدينة خاطئة' }),
        },
      });

      // What the server was sent: the same message, with the answer in its tool part.
      expect(requests[1]!.body.trigger).toBe('submit-message');
      expect(requests[1]!.body.messageId).toBe('msg-approval');
      const sent = requests[1]!.body.messages.at(-1) as unknown as {
        id: string;
        parts: { state?: string; approval?: { approved?: boolean; reason?: string } }[];
      };
      expect(sent.id).toBe('msg-approval');
      const answered = sent.parts.find((part) => part.approval)!;
      expect(answered.state).toBe('approval-responded');
      expect(answered.approval!.approved).toBe(approved);
      expect(answered.approval!.reason).toBe(approved ? undefined : 'مدينة خاطئة');
    });

    it('shows the reply twice when the continuation comes under another message id (so the replay route reuses the id)', async () => {
      scripted.push(asking('msg-approval'), continuing('msg-other', true));
      const { result, tool } = setup();
      act(() => result.current.send('أرسل الرسالة'));
      await waitFor(() => expect(tool()).toMatchObject({ state: 'awaiting-approval' }));
      await waitFor(() => expect(result.current.status).toBe('idle'));

      act(() => result.current.approve('ap-1'));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(result.current.messages.slice(1).map((message) => message.id)).toEqual(['msg-approval', 'msg-other']);
    });

    it('keeps the time of the first answer when a second comes before the card has locked', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      scripted.push(asking('msg-approval'), continuing('msg-approval', true));
      const { result, tool } = setup();
      act(() => result.current.send('أرسل الرسالة'));
      await waitFor(() => expect(tool()).toMatchObject({ state: 'awaiting-approval' }));
      await waitFor(() => expect(result.current.status).toBe('idle'));

      vi.setSystemTime(new Date('2026-12-12T14:14:00Z'));
      act(() => {
        result.current.approve('ap-1');
        vi.setSystemTime(new Date('2026-12-12T14:14:05Z'));
        // The same render: it still has the request waiting, as a card with its buttons still on screen would.
        result.current.approve('ap-1');
      });
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      await letTheSdkRun();

      expect(requests).toHaveLength(2);
      expect(tool()).toMatchObject({ state: 'done', approval: { decision: 'approved', decidedAt: '2026-12-12T14:14:00.000Z' } });
    });

    it('does nothing for an approval that is not waiting: an id it does not know, or one already answered', async () => {
      scripted.push(asking('msg-approval'), continuing('msg-approval', true));
      const { result, tool } = setup();
      act(() => result.current.send('أرسل الرسالة'));
      await waitFor(() => expect(tool()).toMatchObject({ state: 'awaiting-approval' }));
      await waitFor(() => expect(result.current.status).toBe('idle'));

      act(() => result.current.approve('no-such-approval'));
      await letTheSdkRun();
      expect(requests).toHaveLength(1);
      expect(tool()).toMatchObject({ state: 'awaiting-approval' });

      act(() => result.current.approve('ap-1'));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));

      act(() => result.current.reject('ap-1', 'too late'));
      await letTheSdkRun();
      expect(requests).toHaveLength(2);
      expect(tool()).toMatchObject({ state: 'done', approval: { decision: 'approved' } });
    });

    it('leaves an approval the server decides itself alone: there is none to answer, and an answer is not sent', async () => {
      scripted.push(asking('msg-approval', { isAutomatic: true }), continuing('msg-approval', true));
      const { result, tool } = setup();
      act(() => result.current.send('أرسل الرسالة'));
      await waitFor(() => expect(tool()).toMatchObject({ state: 'running' }));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(tool()).not.toHaveProperty('approval');

      // The SDK would take this answer and send the reply on; the person was never the one to give it.
      act(() => result.current.approve('ap-1'));
      await letTheSdkRun();
      expect(requests).toHaveLength(1);
      expect(tool()).toMatchObject({ state: 'running' });
    });

    it('a reply the person stopped, its request still waiting, is no longer stopped once they answer', async () => {
      scripted.push(openStream(upToTheRequest('msg-approval')), continuing('msg-approval', true));
      const { result, tool } = setup();
      act(() => result.current.send('أرسل الرسالة'));
      await waitFor(() => expect(tool()).toMatchObject({ state: 'awaiting-approval' }));

      act(() => result.current.stop());
      await waitFor(() => expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:stopped']));
      expect(tool()).toMatchObject({ state: 'awaiting-approval' });

      act(() => result.current.approve('ap-1'));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:complete']);
      expect(textOf(result.current.messages[1]!.parts)).toBe('Sent.');
    });

    it('a reply that failed, its request still waiting, is no longer failed once they answer', async () => {
      scripted.push([...upToTheRequest('msg-approval'), { type: 'error', errorText: ERROR_TEXT }], continuing('msg-approval', false));
      const { result, tool } = setup();
      act(() => result.current.send('أرسل الرسالة'));
      await waitFor(() => expect(result.current.status).toBe('error'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:error']);
      expect(tool()).toMatchObject({ state: 'awaiting-approval' });

      act(() => result.current.reject('ap-1'));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:complete']);
      expect(result.current.messages[1]!.error).toBeUndefined();
      expect(tool()).toMatchObject({ state: 'denied', approval: { decision: 'rejected' } });
      expect(tool()).not.toHaveProperty('approval.reason');
    });
  });

  it('reports a failed request as an error on the chat', async () => {
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=does-not-exist', throttleMs: 0 }));
    act(() => result.current.send('hello'));
    await waitFor(() => expect(result.current.status).toBe('error'));
  });

  describe('a failed reply (T2.4)', () => {
    it('stays failed, with its text and its error, after the next question', async () => {
      scripted.push(withId(fixtures['ar-error'].chunks, 'msg-failed'), withId(fixtures['ar-basic'].chunks, 'msg-next'));
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=scripted', throttleMs: 0 }));

      act(() => result.current.send('سؤال أول'));
      await waitFor(() => expect(result.current.status).toBe('error'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:error']);

      act(() => result.current.send('سؤال ثانٍ'));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual([
        'user:complete',
        'assistant:error',
        'user:complete',
        'assistant:complete',
      ]);
      expect(result.current.messages[1]!.error).toEqual({ message: ERROR_TEXT, retryable: true });
      expect(textOf(result.current.messages[1]!.parts)).toBe(fixtures['ar-error'].reply);
      expect(result.current.messages[3]!.error).toBeUndefined();
    });

    it('stays in place, failed, after the next question when it failed before its first chunk', async () => {
      failNext = true;
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=en-basic', throttleMs: 0 }));
      act(() => result.current.send('first'));
      await waitFor(() => expect(result.current.status).toBe('error'));

      act(() => result.current.send('second'));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual([
        'user:complete',
        'assistant:error',
        'user:complete',
        'assistant:complete',
      ]);
      expect(result.current.messages[1]).toMatchObject({
        id: `${result.current.messages[0]!.id}-reply`,
        parts: [],
        error: { message: 'upstream model unavailable', retryable: true },
      });
    });

    it('is no longer failed once retried, even when the server reuses the message id', async () => {
      scripted.push(withId(fixtures['ar-error'].chunks, 'msg-same'), withId(fixtures['ar-basic'].chunks, 'msg-same'));
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=scripted', throttleMs: 0 }));
      act(() => result.current.send('سؤال'));
      await waitFor(() => expect(result.current.status).toBe('error'));

      act(() => result.current.retry(result.current.messages[1]!.id));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:complete']);
      expect(textOf(result.current.messages[1]!.parts)).toBe(fixtures['ar-basic'].reply);
      expect(result.current.messages[1]!.error).toBeUndefined();
    });

    it('does not come back when a retry ends without any reply', async () => {
      failNext = true;
      scripted.push([]); // the retry's stream closes before its first chunk, without an error
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=scripted', throttleMs: 0 }));
      act(() => result.current.send('hello'));
      await waitFor(() => expect(result.current.status).toBe('error'));

      act(() => result.current.retry(result.current.messages[1]!.id));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual(['user:complete']);
    });
  });

  describe('a reply with no content yet (carried over from T1.3)', () => {
    it('shows a reply stopped before its first chunk, and retrying it asks the same question again', async () => {
      slowStartMs = 3000;
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=ar-basic', throttleMs: 0 }));

      act(() => result.current.send('سؤال'));
      await waitFor(() => expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:streaming']));
      expect(result.current.messages[1]!.parts).toEqual([]);

      act(() => result.current.stop());
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:stopped']);
      expect(result.current.messages[1]!.parts).toEqual([]);

      act(() => result.current.retry(result.current.messages[1]!.id));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:complete']);
      expect(textOf(result.current.messages[1]!.parts)).toBe(fixtures['ar-basic'].reply);
      expect(requests[1]!.body.messages.map((m) => m.role)).toEqual(['user']);
    });

    it('keeps that stopped reply in place when the next question is sent', async () => {
      slowStartMs = 3000;
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=en-basic', throttleMs: 0 }));
      act(() => result.current.send('first'));
      await waitFor(() => expect(result.current.messages).toHaveLength(2));
      act(() => result.current.stop());
      await waitFor(() => expect(result.current.messages[1]?.status).toBe('stopped'));

      act(() => result.current.send('second'));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual([
        'user:complete',
        'assistant:stopped',
        'user:complete',
        'assistant:complete',
      ]);
    });

    it('shows a request that fails before any reply as an error reply, and retrying it gets the reply', async () => {
      failNext = true;
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=en-basic', throttleMs: 0 }));

      act(() => result.current.send('hello'));
      await waitFor(() => expect(result.current.status).toBe('error'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:error']);
      expect(result.current.messages[1]!.error).toEqual({ message: 'upstream model unavailable', retryable: true });

      act(() => result.current.retry(result.current.messages[1]!.id));
      await waitFor(() => expect(requests).toHaveLength(2));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(roles(result.current.messages)).toEqual(['user:complete', 'assistant:complete']);
      expect(textOf(result.current.messages[1]!.parts)).toBe(fixtures['en-basic'].reply);
    });

    it('ignores a retry for an id it does not know', async () => {
      const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=en-basic', throttleMs: 0 }));
      act(() => result.current.send('hello'));
      await waitFor(() => expect(result.current.messages[1]?.status).toBe('complete'));

      act(() => result.current.retry('no-such-message'));
      expect(result.current.status).toBe('idle');
      expect(requests).toHaveLength(1);
    });
  });
});
