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
    // step-start is dropped: what remains is the reply's text, plus the tool and source parts of the
    // fixtures that have them (fixtures.test.ts checks those part by part).
    const stray = a!.parts.map((part) => part.type as string).filter((type) => !['text', 'tool', 'source'].includes(type));
    expect(stray).toEqual([]);
    expect(a!.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n\n')).toBe(fixture.reply);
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

  it('never marks an earlier reply "streaming" while the next one waits for its first chunk', () => {
    const out = toHiwar([user('u1', 'q1'), earlier, user('u2', 'q2')], { status: 'submitted' });
    expect(out.map((m) => [m.id, m.status])).toEqual([
      ['u1', 'complete'],
      ['a1', 'complete'],
      ['u2', 'complete'],
      ['u2-reply', 'streaming'],
    ]);
  });

  it('carries the chat error on the failed message', () => {
    const out = toHiwar(thread, { status: 'error', error: new Error('rate limited') });
    expect(out.at(-1)!.error).toEqual({ message: 'rate limited', retryable: true });
    expect(out[1]!.error).toBeUndefined();
  });

  it('keeps a failed reply failed, with its own error, once useChat has moved on', () => {
    const out = toHiwar(thread, { status: 'ready', failed: new Map([['a1', new Error('upstream timeout')]]) });
    expect(out.map((m) => [m.id, m.status])).toEqual([
      ['u1', 'complete'],
      ['a1', 'error'],
      ['u2', 'complete'],
      ['a2', 'complete'],
    ]);
    expect(out[1]!.error).toEqual({ message: 'upstream timeout', retryable: true });
    expect(out[3]!.error).toBeUndefined();
  });

  it('shows a failed reply as streaming while a new request continues it', () => {
    const out = toHiwar(thread, { status: 'streaming', failed: new Map([['a2', new Error('upstream timeout')]]) });
    expect(out.at(-1)!.status).toBe('streaming');
    expect(out.at(-1)!.error).toBeUndefined();
  });

  it('drops system messages', () => {
    const system: UIMessage = { id: 's', role: 'system', parts: [{ type: 'text', text: 'be nice' }] };
    expect(toHiwar([system, user('u1', 'q')], { status: 'ready' }).map((m) => m.id)).toEqual(['u1']);
  });
});

describe('toHiwar · replies with no message from useChat yet', () => {
  const emptyReply = (id: string, status: string) => ({ id, role: 'assistant', status, parts: [] });

  it.each(['submitted', 'streaming'] as const)('adds an empty "streaming" reply while useChat is %s', (status) => {
    expect(toHiwar([user('u1', 'q')], { status })).toEqual([
      { id: 'u1', role: 'user', status: 'complete', parts: [{ type: 'text', text: 'q' }] },
      emptyReply('u1-reply', 'streaming'),
    ]);
  });

  it('adds an empty "error" reply, with the error, when the request fails before any reply', () => {
    const out = toHiwar([user('u1', 'q')], { status: 'error', error: new Error('Failed to fetch') });
    expect(out[1]).toEqual({
      ...emptyReply('u1-reply', 'error'),
      error: { message: 'Failed to fetch', retryable: true },
    });
  });

  it('adds an empty "stopped" reply after a question whose reply was stopped before it began, anywhere in the thread', () => {
    const thread = [user('u1', 'q1'), user('u2', 'q2'), assistant('a2', [{ type: 'text', text: 'answer' }])];
    const out = toHiwar(thread, { status: 'ready', stoppedBeforeStart: new Set(['u1']) });
    expect(out.map((m) => [m.id, m.role, m.status])).toEqual([
      ['u1', 'user', 'complete'],
      ['u1-reply', 'assistant', 'stopped'],
      ['u2', 'user', 'complete'],
      ['a2', 'assistant', 'complete'],
    ]);
  });

  it('adds an empty "error" reply, with its error, after a question whose reply failed before it began, anywhere in the thread', () => {
    const thread = [user('u1', 'q1'), user('u2', 'q2'), assistant('a2', [{ type: 'text', text: 'answer' }])];
    const out = toHiwar(thread, { status: 'ready', failedBeforeStart: new Map([['u1', new Error('Failed to fetch')]]) });
    expect(out.map((m) => [m.id, m.role, m.status])).toEqual([
      ['u1', 'user', 'complete'],
      ['u1-reply', 'assistant', 'error'],
      ['u2', 'user', 'complete'],
      ['a2', 'assistant', 'complete'],
    ]);
    expect(out[1]!.error).toEqual({ message: 'Failed to fetch', retryable: true });
  });

  it('lets the current request decide for the last question: a retry shows as waiting at once', () => {
    const out = toHiwar([user('u1', 'q')], { status: 'submitted', stoppedBeforeStart: new Set(['u1']) });
    expect(out[1]).toEqual(emptyReply('u1-reply', 'streaming'));
    const afterFailure = toHiwar([user('u1', 'q')], { status: 'submitted', failedBeforeStart: new Map([['u1', undefined]]) });
    expect(afterFailure[1]).toEqual(emptyReply('u1-reply', 'streaming'));
  });

  it('adds nothing when a reply follows, or when nothing was asked of the last question', () => {
    const answered = [user('u1', 'q'), assistant('a1', [])];
    expect(toHiwar(answered, { status: 'ready', stoppedBeforeStart: new Set(['u1']) }).map((m) => m.id)).toEqual([
      'u1',
      'a1',
    ]);
    expect(toHiwar([user('u1', 'q')], { status: 'ready' }).map((m) => m.id)).toEqual(['u1']);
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

  describe('when the person decided (T3.2)', () => {
    const at = '2026-12-12T14:14:00.000Z';
    /** The approval of a call in `state`, with the hook's record of when each approval was decided. */
    const approvalOf = (state: string, approval: object, decidedAt?: ReadonlyMap<string, string>) => {
      const part = { ...base, state, approval: { id: 'ap1', ...approval } };
      const [, a] = toHiwar([user('u', 'q'), assistant('a', [part])], { status: 'ready', ...(decidedAt && { decidedAt }) });
      const tool = a!.parts[0];
      if (tool?.type !== 'tool') throw new Error('expected a tool part');
      return tool.approval;
    };

    it.each([
      ['approval-responded', { approved: true }, { decision: 'approved' }],
      ['approval-responded', { approved: false, reason: 'wrong city' }, { decision: 'rejected', reason: 'wrong city' }],
      // The call goes on after the decision, and its card keeps the time.
      ['output-available', { approved: true }, { decision: 'approved' }],
      ['output-denied', { approved: false }, { decision: 'rejected' }],
    ] as const)('%s %j: the approval has the time the hook recorded', (state, approval, expected) => {
      expect(approvalOf(state, approval, new Map([['ap1', at]]))).toEqual({ id: 'ap1', ...expected, decidedAt: at });
    });

    it('has no time for an approval that is still waiting, nor for a decision the hook was not told of', () => {
      // Waiting: nothing is decided yet, whatever the record holds (an id the hook reuses can't leak a time).
      expect(approvalOf('approval-requested', {}, new Map([['ap1', at]]))).toEqual({ id: 'ap1' });
      // Decided before a reload: the history has the decision, not its time.
      expect(approvalOf('approval-responded', { approved: true }, new Map([['other', at]]))).toEqual({ id: 'ap1', decision: 'approved' });
      expect(approvalOf('approval-responded', { approved: true })).toEqual({ id: 'ap1', decision: 'approved' });
    });
  });

  describe('an approval the server decides itself (isAutomatic, T3.2)', () => {
    // Nobody is asked, so there is no approval for a card to show, and the call is just running.
    it.each([
      ['approval-requested', { isAutomatic: true }, {}, 'running'],
      ['approval-responded', { isAutomatic: true, approved: true }, {}, 'running'],
      ['approval-responded', { isAutomatic: true, approved: false }, {}, 'denied'],
      ['output-available', { isAutomatic: true, approved: true }, { output: { count: 3 } }, 'done'],
      ['output-denied', { isAutomatic: true, approved: false }, {}, 'denied'],
    ] as const)('%s %j → %s, with no approval', (state, approval, extra, expectedState) => {
      const part = { ...base, state, approval: { id: 'ap1', ...approval }, ...extra };
      const [, a] = toHiwar([user('u', 'q'), assistant('a', [part])], { status: 'ready', decidedAt: new Map([['ap1', '2026-12-12T14:14:00.000Z']]) });
      const tool = a!.parts[0];
      if (tool?.type !== 'tool') throw new Error('expected a tool part');
      expect(tool.state).toBe(expectedState);
      expect(tool).not.toHaveProperty('approval');
    });

    it('is told apart from a manual one by the flag alone', () => {
      const [, a] = toHiwar(
        [user('u', 'q'), assistant('a', [{ ...base, state: 'approval-requested', approval: { id: 'ap1', isAutomatic: false } }])],
        { status: 'ready' },
      );
      expect(a!.parts[0]).toMatchObject({ state: 'awaiting-approval', approval: { id: 'ap1' } });
    });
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
