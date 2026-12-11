import { act, configure, getConfig, renderHook, waitFor } from '@testing-library/react';
import { createUIMessageStreamResponse, simulateReadableStream, type UIMessageChunk } from 'ai';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtures, getFixture } from '@/fixtures';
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
let requests: { url: string; body: { messages: { id: string; role: string }[] } }[] = [];

/** Replies for `?scenario=scripted`, one per request, for flows no fixture covers yet (approvals: T3.2). */
let scripted: UIMessageChunk[][] = [];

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
      return createUIMessageStreamResponse({ stream: simulateReadableStream({ chunks: scripted.shift() ?? [] }) });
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
});

const textOf = (parts: { type: string; text?: string }[]) => parts.map((p) => (p.type === 'text' ? p.text : '')).join('');
const roles = (messages: { role: string; status: string }[]) => messages.map((m) => `${m.role}:${m.status}`);
/** A fixture's chunks under another message id, so two replies in one test don't share an id. */
const withId = (chunks: UIMessageChunk[], messageId: string): UIMessageChunk[] =>
  chunks.map((chunk) => (chunk.type === 'start' ? { ...chunk, messageId } : chunk));
const ERROR_TEXT = 'The model stopped responding (upstream timeout).';

describe('useHiwarChat', () => {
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

  it.each([
    ['approve', true, 'done'],
    ['reject', false, 'denied'],
  ] as const)('%s answers the approval request and continues the reply', async (action, approved, finalState) => {
    const call = { toolCallId: 'call-1' };
    scripted.push(
      [
        { type: 'start', messageId: 'msg-approval' },
        { type: 'start-step' },
        { type: 'tool-input-available', ...call, toolName: 'send_outreach', input: { to: 'sara' }, dynamic: true },
        { type: 'tool-approval-request', ...call, approvalId: 'ap-1' },
        { type: 'finish-step' },
        { type: 'finish' },
      ],
      [
        { type: 'start', messageId: 'msg-approval' },
        approved
          ? { type: 'tool-output-available', ...call, output: { sent: true }, dynamic: true }
          : { type: 'tool-output-denied', ...call },
        { type: 'finish' },
      ],
    );
    const { result } = renderHook(() => useHiwarChat({ api: '/api/chat?scenario=scripted', throttleMs: 0 }));
    const tool = () => result.current.messages[1]?.parts.find((p) => p.type === 'tool');

    act(() => result.current.send('أرسل الرسالة'));
    await waitFor(() => expect(tool()).toMatchObject({ state: 'awaiting-approval', approval: { id: 'ap-1' } }));
    await waitFor(() => expect(result.current.status).toBe('idle'));
    expect(requests).toHaveLength(1);

    act(() => (action === 'approve' ? result.current.approve('ap-1') : result.current.reject('ap-1', 'مدينة خاطئة')));

    await waitFor(() => expect(requests).toHaveLength(2));
    await waitFor(() => expect(tool()).toMatchObject({ state: finalState }));
    const sent = requests[1]!.body.messages.at(-1) as unknown as { parts: { approval?: { approved?: boolean; reason?: string } }[] };
    const answer = sent.parts.find((p) => p.approval)!.approval!;
    expect(answer.approved).toBe(approved);
    expect(answer.reason).toBe(approved ? undefined : 'مدينة خاطئة');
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
