// @vitest-environment node
import type { UIMessage } from 'ai';
import { describe, expect, it } from 'vitest';
import { fixtures, scenarioIds } from '@/fixtures';
import { fold } from '@/fixtures/fold';
import { toHiwar } from './to-hiwar';

const user = (id: string, text: string): UIMessage => ({ id, role: 'user', parts: [{ type: 'text', text }] });
const assistant = (id: string, parts: unknown[]): UIMessage => ({ id, role: 'assistant', parts } as UIMessage);

describe('toHiwar · fixtures', () => {
  it.each(scenarioIds)('%s maps to a complete user + assistant pair', async (id) => {
    const fixture = fixtures[id];
    const reply = await fold(fixture.chunks);
    const [u, a] = toHiwar([user('u1', fixture.prompt), reply], { status: 'ready' });

    expect(u).toEqual({ id: 'u1', role: 'user', status: 'complete', parts: [{ type: 'text', text: fixture.prompt }] });
    expect(a!.id).toBe(`msg-${id}`);
    expect(a!.role).toBe('assistant');
    expect(a!.status).toBe('complete');
    // step-start is dropped; only the text part remains
    expect(a!.parts).toEqual([{ type: 'text', text: fixture.reply }]);
  });

  it('a mid-stream fold is "streaming" while useChat is streaming', async () => {
    const partial = await fold(fixtures['ar-basic'].chunks, { upTo: 10 });
    const [, a] = toHiwar([user('u1', 'q'), partial], { status: 'streaming' });
    expect(a!.status).toBe('streaming');
    expect(a!.parts[0]?.type).toBe('text');
  });
});

describe('toHiwar · message status', () => {
  const earlier = assistant('a1', [{ type: 'text', text: 'first' }]);
  const latest = assistant('a2', [{ type: 'text', text: 'second' }]);
  const thread = [user('u1', 'q1'), earlier, user('u2', 'q2'), latest];

  it.each([
    // [chat status, stoppedIds, expected [a1, a2]]
    ['ready', [], ['complete', 'complete']],
    ['streaming', [], ['complete', 'streaming']],
    ['submitted', [], ['complete', 'streaming']],
    ['error', [], ['complete', 'error']],
    ['ready', ['a2'], ['complete', 'stopped']],
    ['ready', ['a1'], ['stopped', 'complete']],
    ['streaming', ['a2'], ['complete', 'stopped']],
  ] as const)('status=%s stopped=%j → %j', (status, stopped, expected) => {
    const out = toHiwar(thread, { status, stoppedIds: new Set(stopped) });
    expect(out.filter((m) => m.role === 'assistant').map((m) => m.status)).toEqual(expected);
    expect(out.filter((m) => m.role === 'user').every((m) => m.status === 'complete')).toBe(true);
  });

  it('only "streaming" the last message when it is an assistant message', () => {
    const out = toHiwar([user('u1', 'q1'), earlier, user('u2', 'q2')], { status: 'submitted' });
    expect(out.map((m) => m.status)).toEqual(['complete', 'complete', 'complete']);
  });

  it('carries the chat error on the failed message', () => {
    const out = toHiwar(thread, { status: 'error', error: new Error('rate limited') });
    expect(out.at(-1)!.error).toEqual({ message: 'rate limited', retryable: true });
    expect(out[1]!.error).toBeUndefined();
  });

  it('drops system messages', () => {
    const system: UIMessage = { id: 's', role: 'system', parts: [{ type: 'text', text: 'be nice' }] };
    expect(toHiwar([system, user('u1', 'q')], { status: 'ready' }).map((m) => m.id)).toEqual(['u1']);
  });
});

describe('toHiwar · tool parts', () => {
  const base = { type: 'tool-search_lessons', toolCallId: 'call-1', input: { query: 'تنظيف' } };

  it.each([
    ['input-streaming', {}, 'input-streaming', undefined],
    ['input-available', {}, 'running', undefined],
    ['approval-requested', { approval: { id: 'ap1', requestReason: 'Sends messages' } }, 'awaiting-approval', { id: 'ap1', requestReason: 'Sends messages' }],
    ['approval-responded', { approval: { id: 'ap1', approved: true } }, 'running', { id: 'ap1', decision: 'approved' }],
    ['approval-responded', { approval: { id: 'ap1', approved: false, reason: 'wrong city' } }, 'denied', { id: 'ap1', decision: 'rejected', reason: 'wrong city' }],
    ['output-available', { output: { count: 3 } }, 'done', undefined],
    ['output-error', { errorText: 'timeout' }, 'error', undefined],
    ['output-denied', { approval: { id: 'ap1', approved: false } }, 'denied', { id: 'ap1', decision: 'rejected' }],
  ] as const)('%s %j → %s', (state, extra, expectedState, expectedApproval) => {
    const [, a] = toHiwar([user('u', 'q'), assistant('a', [{ ...base, state, ...extra }])], { status: 'ready' });
    const part = a!.parts[0];
    expect(part).toMatchObject({ type: 'tool', id: 'call-1', name: 'search_lessons', state: expectedState, input: { query: 'تنظيف' } });
    if (part?.type !== 'tool') throw new Error('expected a tool part');
    expect(part.approval).toEqual(expectedApproval);
    if (state === 'output-available') expect(part.output).toEqual({ count: 3 });
    if (state === 'output-error') expect(part.errorText).toBe('timeout');
  });

  it('reads the name of a dynamic tool from toolName', () => {
    const [, a] = toHiwar(
      [user('u', 'q'), assistant('a', [{ type: 'dynamic-tool', toolName: 'send_outreach', toolCallId: 'c2', state: 'input-available', input: {} }])],
      { status: 'ready' },
    );
    expect(a!.parts[0]).toMatchObject({ type: 'tool', name: 'send_outreach', state: 'running' });
  });
});

describe('toHiwar · sources, files and dropped parts', () => {
  it('numbers sources in order and keeps text around them', () => {
    const [, a] = toHiwar(
      [
        user('u', 'q'),
        assistant('a', [
          { type: 'step-start' },
          { type: 'reasoning', text: 'thinking…' },
          { type: 'text', text: 'جواب [1] [2]' },
          { type: 'source-url', sourceId: 's-a', url: 'https://learn2ux.com/lessons/4', title: 'الدرس 4' },
          { type: 'source-document', sourceId: 's-b', mediaType: 'application/pdf', title: 'Guide.pdf' },
          { type: 'source-url', sourceId: 's-c', url: 'https://example.com/x' },
          { type: 'data-weather', data: { t: 20 } },
        ]),
      ],
      { status: 'ready' },
    );
    expect(a!.parts).toEqual([
      { type: 'text', text: 'جواب [1] [2]' },
      { type: 'source', index: 1, id: 's-a', title: 'الدرس 4', url: 'https://learn2ux.com/lessons/4' },
      { type: 'source', index: 2, id: 's-b', title: 'Guide.pdf' },
      { type: 'source', index: 3, id: 's-c', title: 'https://example.com/x', url: 'https://example.com/x' },
    ]);
  });

  it('maps file parts with a stable id and a fallback name', () => {
    const msg: UIMessage = {
      id: 'u9',
      role: 'user',
      parts: [
        { type: 'text', text: 'لخّص هذا' },
        { type: 'file', mediaType: 'application/pdf', filename: 'notes.pdf', url: 'data:application/pdf;base64,AAA' },
        { type: 'file', mediaType: 'image/png', url: 'blob:x' },
      ],
    };
    const [m] = toHiwar([msg], { status: 'ready' });
    expect(m!.parts.slice(1)).toEqual([
      { type: 'file', id: 'u9-file-0', name: 'notes.pdf', mediaType: 'application/pdf', url: 'data:application/pdf;base64,AAA' },
      { type: 'file', id: 'u9-file-1', name: 'file', mediaType: 'image/png', url: 'blob:x' },
    ]);
  });
});
