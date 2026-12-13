import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fixtures } from '@/fixtures';
import type { HiwarMessage, HiwarStatus, Locale } from '../core/types';
import { HiwarProvider } from './hiwar-provider';
import { Thread } from './thread';

// jsdom has no layout: scrolling itself is tested in Playwright (AUDIT R9). It also has no
// ResizeObserver, which use-stick-to-bottom needs to start.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const question = (id: string, text: string): HiwarMessage => ({
  id,
  role: 'user',
  status: 'complete',
  parts: [{ type: 'text', text }],
});

const answer = (id: string, status: HiwarStatus, text?: string): HiwarMessage => ({
  id,
  role: 'assistant',
  status,
  parts: text ? [{ type: 'text', text }] : [],
});

function renderThread(locale: Locale, messages: HiwarMessage[], onRetry?: (messageId: string) => void) {
  const ui = (next: HiwarMessage[], retry = onRetry) => (
    <HiwarProvider locale={locale}>
      <Thread messages={next} empty={<p>ابدأ بسؤال</p>} onRetry={retry} />
    </HiwarProvider>
  );
  const view = render(ui(messages));
  return {
    ...view,
    update: (next: HiwarMessage[], retry = onRetry) => view.rerender(ui(next, retry)),
  };
}

// Not getByRole('status'): Copy under each finished reply has its own region, for "Copied".
const announced = () => document.querySelector('[data-hiwar="announcer"]')!.textContent;
const arBasic = fixtures['ar-basic'].reply;

describe('Thread', () => {
  it('shows the messages in order, or the empty state when there are none', () => {
    const { container, update } = renderThread('ar', []);
    expect(screen.getByText('ابدأ بسؤال')).toBeInTheDocument();

    update([question('u1', 'سؤال'), answer('a1', 'complete', 'جواب.')]);
    expect(screen.queryByText('ابدأ بسؤال')).toBeNull();
    const roles = [...container.querySelectorAll('[data-hiwar="message"]')].map((m) => m.getAttribute('data-role'));
    expect(roles).toEqual(['user', 'assistant']);
  });

  it('takes its direction and language from the provider, and is a named, focusable region', () => {
    const { container } = renderThread('ar', []);
    const root = container.querySelector('[data-hiwar="thread"]')!;
    expect(root.getAttribute('dir')).toBe('rtl');
    expect(root.getAttribute('lang')).toBe('ar');
    expect(screen.getByRole('region', { name: 'المحادثة' })).toHaveAttribute('tabindex', '0');
  });

  it('says nothing for a conversation that loads already finished', () => {
    renderThread('ar', [question('u1', 'سؤال'), answer('a1', 'complete', arBasic)]);
    expect(announced()).toBe('');
  });

  it('announces a reply once it finishes, with its first sentence, and never the streaming text', () => {
    const { update } = renderThread('ar', [question('u1', 'سؤال'), answer('a1', 'streaming')]);
    update([question('u1', 'سؤال'), answer('a1', 'streaming', arBasic.slice(0, 80))]);
    expect(announced()).toBe('');
    // The streaming text is outside every live region.
    const streamed = screen.getByText(/دالة التنظيف/);
    expect(streamed.closest('[aria-live], [role="status"], [role="log"], [role="alert"]')).toBeNull();

    update([question('u1', 'سؤال'), answer('a1', 'complete', arBasic)]);
    expect(announced()).toBe('اكتمل الرد: دالة التنظيف هي الدالة التي تُرجعها من useEffect.');
  });

  it.each([
    ['ar', 'stopped', 'توقف الرد'],
    ['ar', 'error', 'حدث خطأ أثناء الرد.'],
    ['en', 'stopped', 'Reply stopped'],
    ['en', 'error', 'Something went wrong with this reply.'],
  ] as const)('%s: announces a reply that ends %s, even before its first words', (locale, status, expected) => {
    const { update } = renderThread(locale, [question('u1', 'q'), answer('u1-reply', 'streaming')]);
    update([question('u1', 'q'), answer('u1-reply', status)]);
    expect(announced()).toBe(expected);
  });

  it('clears the region when the next reply starts, so the same words are announced again', () => {
    const first = [question('u1', 'q'), answer('a1', 'complete', 'Done. More.')];
    const { update } = renderThread('en', [question('u1', 'q'), answer('a1', 'streaming', 'Done.')]);
    update(first);
    expect(announced()).toBe('Reply finished: Done.');

    update([...first, question('u2', 'q'), answer('u2-reply', 'streaming')]);
    expect(announced()).toBe('');
    update([...first, question('u2', 'q'), answer('a2', 'complete', 'Done. Again.')]);
    expect(announced()).toBe('Reply finished: Done.');
  });

  it('announces "Reply finished" alone when the reply has no prose', () => {
    const { update } = renderThread('en', [question('u1', 'q'), answer('a1', 'streaming')]);
    update([question('u1', 'q'), answer('a1', 'complete', '```ts\nconst a = 1;\n```')]);
    expect(announced()).toBe('Reply finished');
  });
});

describe('Thread · Retry (T2.4)', () => {
  const earlier = [question('u1', 'q1'), answer('a1', 'error', 'Part of a reply')];
  /** For each reply, in order: whether it has Retry. */
  const retryUnder = (container: HTMLElement) =>
    [...container.querySelectorAll('[data-hiwar="message"][data-role="assistant"]')].map(
      (reply) => within(reply as HTMLElement).queryByRole('button', { name: 'Retry' }) !== null,
    );

  it.each(['complete', 'stopped', 'error'] as const)(
    'is under the latest reply alone once it is %s, even when an earlier one failed',
    (status) => {
      const { container } = renderThread('en', [...earlier, question('u2', 'q2'), answer('a2', status, 'Text.')], vi.fn());
      expect(retryUnder(container)).toEqual([false, true]);
    },
  );

  it.each([
    ['while the latest reply streams', [...earlier, question('u2', 'q2'), answer('a2', 'streaming', 'Te')], vi.fn()],
    ['when the last message is a question', [...earlier, question('u2', 'q2')], vi.fn()],
    ['without onRetry', [...earlier, question('u2', 'q2'), answer('a2', 'complete', 'Text.')], undefined],
  ] as const)('is under no reply %s', (_case, messages, onRetry) => {
    const { container } = renderThread('en', [...messages], onRetry);
    expect(retryUnder(container).some(Boolean)).toBe(false);
  });

  it('leaves a reply once the next question is asked, and comes back when the old reply is the latest again', () => {
    const answered = [question('u1', 'q1'), answer('a1', 'complete', 'Text.')];
    const { container, update } = renderThread('en', answered, vi.fn());
    expect(retryUnder(container)).toEqual([true]);

    update([...answered, question('u2', 'q2'), answer('u2-reply', 'streaming')]);
    expect(retryUnder(container)).toEqual([false, false]);
    update(answered);
    expect(retryUnder(container)).toEqual([true]);
  });

  it('asks for the reply again, and keeps focus in the conversation when the button goes away', async () => {
    const onRetry = vi.fn();
    const { update } = renderThread('en', earlier, onRetry);
    const retry = screen.getByRole('button', { name: 'Retry' });
    retry.focus();
    await userEvent.click(retry);
    expect(onRetry).toHaveBeenCalledExactlyOnceWith('a1');
    const conversation = screen.getByRole('region', { name: 'Conversation' });
    expect(conversation).toHaveFocus();

    // The adapter replaces the reply with one that waits for its first chunk.
    update([question('u1', 'q1'), answer('u1-reply', 'streaming')]);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(conversation).toHaveFocus();
  });

  it('calls the onRetry it was given last (adapters give a new one with every update)', async () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { update } = renderThread('en', earlier, first);
    update(earlier, latest);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(latest).toHaveBeenCalledExactlyOnceWith('a1');
    expect(first).not.toHaveBeenCalled();
  });
});

describe('Thread · Retry on a failed tool call (T3.1)', () => {
  const failedCall = (id: string): HiwarMessage => ({
    id,
    role: 'assistant',
    status: 'complete',
    parts: [
      { type: 'tool', id: `call-${id}`, name: 'searchLessons', state: 'error', input: { query: 'q' }, errorText: 'Timed out' },
      { type: 'text', text: 'It failed.' },
    ],
  });
  const thread = [question('u1', 'q1'), failedCall('a1'), question('u2', 'q2'), failedCall('a2')];
  /** For each tool card, in order: whether it has Retry. */
  const retryOnCards = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>('[data-hiwar="tool-call"]')].map(
      (card) => within(card).queryByRole('button', { name: 'Retry' }) !== null,
    );

  it('is on the card in the latest reply alone: retrying an earlier reply would drop the rest', () => {
    const { container } = renderThread('en', thread, vi.fn());
    expect(retryOnCards(container)).toEqual([false, true]);
  });

  it('asks for the reply the card is in, and keeps focus in the conversation when the card goes away', async () => {
    const onRetry = vi.fn();
    const { container, update } = renderThread('en', thread, onRetry);
    const retry = within(container.querySelectorAll<HTMLElement>('[data-hiwar="tool-call"]')[1]!).getByRole('button', { name: 'Retry' });
    retry.focus();
    await userEvent.click(retry);
    expect(onRetry).toHaveBeenCalledExactlyOnceWith('a2');
    expect(screen.getByRole('region', { name: 'Conversation' })).toHaveFocus();

    // The adapter replaces the reply with one that waits for its first chunk.
    update([...thread.slice(0, 3), answer('u2-reply', 'streaming')]);
    expect(screen.getByRole('region', { name: 'Conversation' })).toHaveFocus();
  });
});

describe('Thread · approvals (T3.2)', () => {
  type Answer = (approvalId: string) => void;
  type Decline = (approvalId: string, reason?: string) => void;

  /** A reply that stopped to ask: a few words, and a call that waits for a yes. */
  const asking = (id: string, status: HiwarStatus = 'complete'): HiwarMessage => ({
    id,
    role: 'assistant',
    status,
    parts: [
      { type: 'text', text: 'I drafted one message.' },
      {
        type: 'tool',
        id: `call-${id}`,
        name: 'send_outreach',
        state: 'awaiting-approval',
        input: { to: ['sara'] },
        approval: { id: `ap-${id}`, requestReason: 'Scout wants to send this message.' },
      },
    ],
  });
  const waiting = [question('u1', 'q1'), asking('a1'), question('u2', 'q2'), asking('a2')];

  function renderAsking(messages: HiwarMessage[], onApprove?: Answer, onReject?: Decline) {
    const ui = (next: HiwarMessage[], approve = onApprove, reject = onReject) => (
      <HiwarProvider locale="en">
        <Thread messages={next} onApprove={approve} onReject={reject} />
      </HiwarProvider>
    );
    const view = render(ui(messages));
    return { ...view, update: (next: HiwarMessage[], approve = onApprove, reject = onReject) => view.rerender(ui(next, approve, reject)) };
  }
  /** For each request, in order: whether it has Approve. */
  const approveOn = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>('[data-hiwar="approval"]')].map(
      (card) => within(card).queryByRole('button', { name: 'Approve' }) !== null,
    );

  it('is on the request in the latest reply alone: an earlier one shows what was asked, with nothing to press', () => {
    const { container } = renderAsking(waiting, vi.fn(), vi.fn());
    expect(approveOn(container)).toEqual([false, true]);
    expect(within(container.querySelectorAll<HTMLElement>('[data-hiwar="approval"]')[0]!).getByText('Scout wants to send this message.')).toBeInTheDocument();
  });

  it.each([
    ['stopped', 'stopped'],
    ['failed', 'error'],
  ] as const)('is on the request of a latest reply that %s: its question is still open', (_case, status) => {
    const { container } = renderAsking([question('u1', 'q1'), asking('a1', status)], vi.fn(), vi.fn());
    expect(approveOn(container)).toEqual([true]);
  });

  it.each([
    ['while the latest reply streams', [question('u1', 'q1'), asking('a1', 'streaming')], vi.fn(), vi.fn()],
    ['when the last message is a question', [question('u1', 'q1'), asking('a1'), question('u2', 'q2')], vi.fn(), vi.fn()],
    ['without handlers', [question('u1', 'q1'), asking('a1')], undefined, undefined],
    ['with only onApprove', [question('u1', 'q1'), asking('a1')], vi.fn(), undefined],
    ['with only onReject', [question('u1', 'q1'), asking('a1')], undefined, vi.fn()],
  ] as const)('is on no request %s', (_case, messages, onApprove, onReject) => {
    const { container } = renderAsking([...messages], onApprove, onReject);
    expect(approveOn(container).some(Boolean)).toBe(false);
  });

  it('leaves a request once the next question is asked, and comes back when the request is the latest again', () => {
    const asked = [question('u1', 'q1'), asking('a1')];
    const { container, update } = renderAsking(asked, vi.fn(), vi.fn());
    expect(approveOn(container)).toEqual([true]);

    update([...asked, question('u2', 'q2'), answer('u2-reply', 'streaming')]);
    expect(approveOn(container)).toEqual([false]);
    update(asked);
    expect(approveOn(container)).toEqual([true]);
  });

  it('gives the approval id to onApprove, and nothing to onReject', async () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    renderAsking([question('u1', 'q1'), asking('a1')], onApprove, onReject);

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onApprove).toHaveBeenCalledExactlyOnceWith('ap-a1');
    expect(onReject).not.toHaveBeenCalled();
  });

  it('gives onReject the reason that was typed', async () => {
    const onReject = vi.fn();
    renderAsking([question('u1', 'q1'), asking('a1')], vi.fn(), onReject);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Reason for rejecting (optional)' }), 'Wrong city{Enter}');
    expect(onReject).toHaveBeenCalledExactlyOnceWith('ap-a1', 'Wrong city');
  });

  it('calls the handlers it was given last (adapters give new ones with every update)', async () => {
    const [firstApprove, firstReject, latestApprove, latestReject] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
    const asked = [question('u1', 'q1'), asking('a1')];
    const { update } = renderAsking(asked, firstApprove, firstReject);
    update(asked, latestApprove, latestReject);

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(latestApprove).toHaveBeenCalledExactlyOnceWith('ap-a1');
    expect(firstApprove).not.toHaveBeenCalled();
  });

  it('calls the onReject it was given last, too', async () => {
    const [firstReject, latestReject] = [vi.fn(), vi.fn()];
    const asked = [question('u1', 'q1'), asking('a1')];
    const { update } = renderAsking(asked, vi.fn(), firstReject);
    update(asked, vi.fn(), latestReject);

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.keyboard('{Enter}');
    expect(latestReject).toHaveBeenCalledExactlyOnceWith('ap-a1', undefined);
    expect(firstReject).not.toHaveBeenCalled();
  });
});

describe('Thread · what a finished reply announces (T3.2)', () => {
  const tool = (state: 'done' | 'running' | 'awaiting-approval'): HiwarMessage['parts'][number] => ({
    type: 'tool',
    id: 'call-1',
    name: 'send_outreach',
    state,
    input: {},
  });
  const reply = (status: HiwarStatus, parts: HiwarMessage['parts']): HiwarMessage => ({ id: 'a1', role: 'assistant', status, parts });
  const asked = question('u1', 'q');

  it('says the first sentence of the last text, since a reply goes on after a tool call', () => {
    const { update } = renderThread('en', [asked, reply('streaming', [{ type: 'text', text: 'First I will look.' }])]);
    update([
      asked,
      reply('complete', [
        { type: 'text', text: 'First I will look. Then more.' },
        tool('done'),
        { type: 'text', text: 'Found two lessons. See below.' },
      ]),
    ]);
    expect(announced()).toBe('Reply finished: Found two lessons.');
  });

  it('skips a last text that is blank or only code, and a reply with no text at all says "Reply finished" alone', () => {
    const { update } = renderThread('en', [asked, reply('streaming', [])]);
    update([asked, reply('complete', [{ type: 'text', text: 'Found two lessons.' }, tool('done'), { type: 'text', text: '  \n ' }])]);
    expect(announced()).toBe('Reply finished: Found two lessons.');

    update([asked, reply('streaming', [])]);
    update([asked, reply('complete', [tool('done')])]);
    expect(announced()).toBe('Reply finished');
  });

  it('says what an approval added: the same reply goes on after the answer, and its closing words are announced', () => {
    const intro = { type: 'text', text: 'I drafted one message.' } as const;
    const { update } = renderThread('en', [asked, reply('streaming', [intro])]);
    update([asked, reply('complete', [intro, tool('awaiting-approval')])]);
    expect(announced()).toBe('Reply finished: I drafted one message. Approval needed: send_outreach');

    // The answer starts the same reply again: the region is emptied, and then says how it ended.
    update([asked, reply('streaming', [intro, tool('running')])]);
    expect(announced()).toBe('');
    update([asked, reply('complete', [intro, tool('done'), { type: 'text', text: 'Sent. Sara has it now.' }])]);
    expect(announced()).toBe('Reply finished: Sent.');
  });
});

describe('Thread · announcing an approval request (T5.1)', () => {
  const waiting = (name: string, over: object = {}): HiwarMessage['parts'][number] => ({ type: 'tool', id: `c-${name}`, name, state: 'awaiting-approval', approval: { id: `a-${name}` }, ...over }) as HiwarMessage['parts'][number];
  const reply = (status: HiwarStatus, parts: HiwarMessage['parts']): HiwarMessage => ({ id: 'a1', role: 'assistant', status, parts });
  const asked = question('u1', 'q');

  it('says that approval is needed, and for which tool, when a reply ends on a request', () => {
    const { update } = renderThread('en', [asked, reply('streaming', [])]);
    update([asked, reply('complete', [waiting('delete_file')])]);
    expect(announced()).toBe('Reply finished. Approval needed: delete_file');
  });

  it('says it in Arabic, and names every tool that waits', () => {
    const { update } = renderThread('ar', [asked, reply('streaming', [])]);
    update([asked, reply('complete', [waiting('a_tool'), waiting('b_tool')])]);
    expect(announced()).toBe('اكتمل الرد. مطلوب موافقتك: a_tool، b_tool');
  });

  it('adds nothing when the request has an answer, or when the reply was stopped or failed', () => {
    const { update } = renderThread('en', [asked, reply('streaming', [])]);
    update([asked, reply('complete', [waiting('x', { state: 'done', approval: { id: 'a', decision: 'approved' } })])]);
    expect(announced()).toBe('Reply finished');
    update([asked, reply('streaming', [])]);
    update([asked, reply('stopped', [waiting('x')])]);
    expect(announced()).toBe('Reply stopped');
  });
});

describe('Thread · Edit (T4.1)', () => {
  const thread = (messages: HiwarMessage[], onEdit?: (id: string, text: string) => void) => (
    <HiwarProvider locale="en">
      <Thread messages={messages} onEdit={onEdit} />
    </HiwarProvider>
  );
  const edits = () => screen.queryAllByRole('button', { name: 'Edit' });
  const conversation = [question('u1', 'First?'), answer('a1', 'complete', 'First answer.'), question('u2', 'Second?'), answer('a2', 'complete', 'Second answer.')];

  it('gives every user message an Edit button once onEdit is given, and nothing to the replies', () => {
    const { rerender } = render(thread(conversation));
    expect(edits()).toHaveLength(0);

    rerender(thread(conversation, vi.fn()));
    expect(edits()).toHaveLength(2);
    for (const button of edits()) expect(button.closest('[data-role]')).toHaveAttribute('data-role', 'user');
  });

  it.each([
    ['a reply streams', [...conversation.slice(0, 3), answer('a2', 'streaming', 'Second')]],
    ['a reply waits for its first words', [...conversation.slice(0, 3), answer('a2', 'streaming')]],
  ])('has no Edit while %s, and has it back when the reply ends', (_, streaming) => {
    const onEdit = vi.fn();
    const { rerender } = render(thread(streaming, onEdit));
    expect(edits()).toHaveLength(0);

    rerender(thread(conversation, onEdit));
    expect(edits()).toHaveLength(2);
  });

  it('keeps Edit after a reply that was stopped or failed', () => {
    render(thread([question('u1', 'First?'), answer('a1', 'stopped', 'Part of it'), question('u2', 'Second?'), answer('a2', 'error')], vi.fn()));
    expect(edits()).toHaveLength(2);
  });

  it('closes an open box when a reply starts', async () => {
    const events = userEvent.setup();
    const onEdit = vi.fn();
    const { rerender } = render(thread(conversation, onEdit));
    await events.click(edits()[0]!);
    expect(screen.getByRole('textbox')).toBeInTheDocument();

    rerender(thread([...conversation, question('u3', 'Third?'), answer('a3', 'streaming')], onEdit));
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('sends the edit to the latest onEdit given, with the message id, and keeps focus in the conversation', async () => {
    const events = userEvent.setup();
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(thread(conversation, first));
    rerender(thread(conversation, latest));

    await events.click(edits()[0]!);
    await events.type(screen.getByRole('textbox'), ' Please.{Enter}');
    expect(latest).toHaveBeenCalledExactlyOnceWith('u1', 'First? Please.');
    expect(first).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Conversation' })).toHaveFocus();
  });
});
