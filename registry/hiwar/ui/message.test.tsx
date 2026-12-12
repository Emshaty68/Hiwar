import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fixtures } from '@/fixtures';
import { createStrings } from '../core/strings';
import type { Approval, Dir, HiwarMessage, HiwarStatus, HiwarToolPart, Locale, ToolState } from '../core/types';
import { HiwarProvider } from './hiwar-provider';
import { Message } from './message';

const user = (text: string): HiwarMessage => ({
  id: 'u1',
  role: 'user',
  status: 'complete',
  parts: [{ type: 'text', text }],
});

const reply = (status: HiwarStatus, text?: string): HiwarMessage => ({
  id: 'a1',
  role: 'assistant',
  status,
  parts: text === undefined ? [] : [{ type: 'text', text }],
  ...(status === 'error' && { error: { message: 'Failed to fetch', retryable: true } }),
});

const renderIn = (locale: Locale, ui: ReactElement, dir?: Dir) =>
  render(
    <HiwarProvider locale={locale} dir={dir}>
      {ui}
    </HiwarProvider>,
  );

const statusLine = (container: HTMLElement) => container.querySelector('[data-hiwar="status"]')?.textContent ?? null;

describe('Message · user', () => {
  it.each([
    ['Arabic with a Latin first word, in an English UI', 'en', 'useEffect: اشرح لي دالة التنظيف في React 19', 'rtl'],
    ['English in an Arabic UI', 'ar', 'How does the cleanup work?', 'ltr'],
    ['no letters at all: the UI direction', 'ar', '123 👍', 'rtl'],
  ] as const)('takes the direction of its own text: %s', (_, locale, text, dir) => {
    renderIn(locale, <Message message={user(text)} />);
    expect(screen.getByText(text).getAttribute('dir')).toBe(dir);
  });

  it('keeps line breaks, and tells screen readers who wrote it', () => {
    const { container } = renderIn('en', <Message message={user('first line\nsecond line')} />);
    expect(container.querySelector('p')?.textContent).toBe('first line\nsecond line');
    expect(screen.getByText('You:')).toHaveClass('sr-only');
  });
});

describe('Message · code in an Arabic reply (D14)', () => {
  it('keeps the code block LTR, header and copy button included, while the prose is RTL', () => {
    // In an RTL thread: Thread sets dir on its root, Message sets none.
    const { container } = renderIn(
      'ar',
      <div dir="rtl">
        <Message message={reply('complete', fixtures['ar-code'].reply)} />
      </div>,
    );
    const effectiveDir = (el: Element | null) => el?.closest('[dir]')?.getAttribute('dir');
    expect(effectiveDir(container.querySelector('p'))).toBe('rtl');

    const block = container.querySelector('[data-streamdown="code-block"]');
    expect(block?.getAttribute('dir')).toBe('ltr');
    expect(block!.contains(screen.getByRole('button', { name: createStrings('ar').copyCode }))).toBe(true);
    // Nothing inside turns back: header, copy button and its label, and the code are all LTR.
    const inside = [...block!.querySelectorAll('*')];
    expect(inside.length).toBeGreaterThan(10);
    expect(new Set(inside.map(effectiveDir))).toEqual(new Set(['ltr']));
  });
});

describe('Message · assistant', () => {
  it.each([
    ['ar', undefined, 'المساعد'],
    ['en', undefined, 'Assistant'],
    ['en', 'Scout', 'Scout'],
  ] as const)('%s shows the name %s → %s above the reply', (locale, name, shown) => {
    renderIn(locale, <Message message={reply('complete', 'Hi.')} assistantName={name} />);
    expect(screen.getByText(shown)).toBeInTheDocument();
  });

  it('renders the reply as markdown', () => {
    const { container } = renderIn('ar', <Message message={reply('complete', 'نص **مهم** هنا.')} />);
    // Streamdown renders bold as a span, not <strong>.
    expect(container.querySelector('[data-streamdown="strong"]')?.textContent).toBe('مهم');
    expect(container.textContent).not.toContain('**');
  });

  it.each([
    // [status, text, Arabic status line, English status line]
    ['streaming', undefined, 'جارٍ كتابة الرد…', 'Writing a reply…'],
    ['streaming', 'بداية الرد', null, null],
    ['complete', 'الرد كاملًا.', null, null],
    ['stopped', undefined, 'توقف الرد', 'Reply stopped'],
    ['stopped', 'رد لم يكتمل', 'توقف الرد', 'Reply stopped'],
    ['error', undefined, 'حدث خطأ أثناء الرد.', 'Something went wrong with this reply.'],
    ['error', 'رد لم يكتمل', 'حدث خطأ أثناء الرد.', 'Something went wrong with this reply.'],
  ] as const)('status %s with text %j shows the status line %j', (status, text, arLine, enLine) => {
    for (const [locale, line] of [
      ['ar', arLine],
      ['en', enLine],
    ] as const) {
      const { container, unmount } = renderIn(locale, <Message message={reply(status, text)} />);
      expect(container.querySelector('[data-hiwar="message"]')?.getAttribute('data-status')).toBe(status);
      expect(statusLine(container)).toBe(line);
      if (text) expect(screen.getByText(text)).toBeInTheDocument();
      unmount();
    }
  });

  it('never shows the raw error text, which may be technical or in another language', () => {
    renderIn('ar', <Message message={reply('error')} />);
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
  });
});

describe('Message · sources (T2.3)', () => {
  // The ar-citations fixture as the adapter turns it into a message: sources first, then the text.
  const cited: HiwarMessage = {
    id: 'a1',
    role: 'assistant',
    status: 'complete',
    parts: [
      { type: 'source', index: 1, id: 'src-1', title: 'useEffect – React', url: 'https://react.dev/reference/react/useEffect' },
      { type: 'source', index: 2, id: 'src-2', title: 'الدرس 4: التأثيرات الجانبية', url: 'https://example.com/lessons/4' },
      { type: 'text', text: fixtures['ar-citations'].reply },
    ],
  };

  it('ar-citations: markers in the text, and under the reply a chip that lists the sources', async () => {
    const user = userEvent.setup();
    const { container } = renderIn('ar', <Message message={cited} />);
    expect(screen.getAllByRole('button', { name: /^المصدر / }).map((marker) => marker.textContent)).toEqual(['1', '1', '2', '2']);

    const chip = screen.getByRole('button', { name: 'مصدران' });
    expect(container.querySelector('[data-hiwar="message"]')?.lastElementChild).toContainElement(chip);
    await user.click(chip);
    expect(within(screen.getByRole('list')).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'useEffect – React',
      'الدرس 4: التأثيرات الجانبية',
    ]);
  });

  it('shows no chip, and no markers, for a reply without sources', () => {
    renderIn('ar', <Message message={reply('complete', 'نص [1].')} />);
    // Copy is the only button: no chip ("مصدر واحد", "مصدران"…) and no marker ("المصدر 1").
    expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: 'نسخ' })]);
    expect(screen.getByText('نص [1].')).toBeInTheDocument();
  });
});

describe('Message · tool calls (T3.1)', () => {
  const tool = (state: ToolState, extra: Partial<HiwarToolPart> = {}): HiwarToolPart => ({
    type: 'tool',
    id: 'call-1',
    name: 'searchLessons',
    state,
    input: { query: 'تنظيف' },
    ...extra,
  });
  /** The ar-tool reply as the adapter gives it: text, the call, text. */
  const withTool = (part: HiwarToolPart, status: HiwarStatus = 'complete'): HiwarMessage => ({
    id: 'a1',
    role: 'assistant',
    status,
    parts: [
      { type: 'text', text: 'سأبحث في دروس الدورة.' },
      part,
      { type: 'text', text: 'وجدت درسين.' },
    ],
  });
  const cardIn = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-hiwar="tool-call"]');

  it('shows the call as a card among the text, in the order it came', () => {
    const { container } = renderIn('ar', <Message message={withTool(tool('done', { output: { count: 2 } }))} />);
    const card = cardIn(container)!;
    expect(card).toHaveAttribute('data-state', 'done');
    expect(screen.getByText('سأبحث في دروس الدورة.').compareDocumentPosition(card)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(card.compareDocumentPosition(screen.getByText('وجدت درسين.'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows every call of a reply, each card in its own state', () => {
    const message: HiwarMessage = {
      id: 'a1',
      role: 'assistant',
      status: 'streaming',
      parts: [tool('done', { id: 'c1', output: {} }), tool('error', { id: 'c2', errorText: 'x' }), tool('running', { id: 'c3' })],
    };
    const { container } = renderIn('en', <Message message={message} />);
    expect([...container.querySelectorAll('[data-hiwar="tool-call"]')].map((card) => card.getAttribute('data-state'))).toEqual([
      'done',
      'error',
      'running',
    ]);
  });

  it('follows the call as it goes on, though a message that has not changed is not drawn again', () => {
    const wrap = (message: HiwarMessage) => (
      <HiwarProvider locale="en">
        <Message message={message} />
      </HiwarProvider>
    );
    const { container, rerender } = render(wrap(withTool(tool('input-streaming', { input: { query: 'دا' } }), 'streaming')));
    expect(cardIn(container)).toHaveAttribute('data-state', 'input-streaming');
    expect(container.querySelector('pre')).toHaveTextContent('"query": "دا"');

    // The input grows as it streams: the same message, the same parts, a new object each time.
    rerender(wrap(withTool(tool('input-streaming', { input: { query: 'دالة التنظيف' } }), 'streaming')));
    expect(container.querySelector('pre')).toHaveTextContent('"query": "دالة التنظيف"');

    rerender(wrap(withTool(tool('running', { input: { query: 'دالة التنظيف' } }), 'streaming')));
    expect(cardIn(container)).toHaveAttribute('data-state', 'running');

    rerender(wrap(withTool(tool('done', { input: { query: 'دالة التنظيف' }, output: { count: 2 } }), 'streaming')));
    expect(cardIn(container)).toHaveAttribute('data-state', 'done');
    // It closed itself on finishing: nobody had opened or closed it by hand.
    expect(within(cardIn(container)!).getByRole('button', { name: /searchLessons/ })).toHaveAttribute('aria-expanded', 'false');
  });

  it.each(['awaiting-approval', 'denied'] as const)(
    'draws no call card for a call that is %s: its ApprovalCard stands for it (T3.2), and the text still shows',
    (state) => {
      // Without an approval there is nothing to show for it, and nothing breaks.
      const { container } = renderIn('ar', <Message message={withTool(tool(state))} />);
      expect(cardIn(container)).toBeNull();
      expect(container.querySelector('[data-hiwar="approval"]')).toBeNull();
      expect(screen.getByText('سأبحث في دروس الدورة.')).toBeInTheDocument();
      expect(screen.getByText('وجدت درسين.')).toBeInTheDocument();
    },
  );

  it('does not say "Writing a reply…" beside a call that is running: the card is the activity', () => {
    const running: HiwarMessage = { id: 'a1', role: 'assistant', status: 'streaming', parts: [tool('running')] };
    const { container } = renderIn('en', <Message message={running} />);
    expect(statusLine(container)).toBeNull();
  });

  it.each(['done', 'error'] as const)('says "Writing a reply…" once the call is %s and no words have come yet', (state) => {
    const message: HiwarMessage = { id: 'a1', role: 'assistant', status: 'streaming', parts: [tool(state, { output: {}, errorText: 'x' })] };
    const { container } = renderIn('en', <Message message={message} />);
    expect(statusLine(container)).toBe('Writing a reply…');
  });

  describe('Retry on a failed call', () => {
    const failed = tool('error', { errorText: 'Timed out' });
    const retryOnCard = (container: HTMLElement) => within(cardIn(container)!).queryByRole('button', { name: 'Retry' });

    it('asks for the reply the call is in, once it has ended: the same as Retry under the reply', async () => {
      const onRetry = vi.fn();
      const { container } = renderIn('en', <Message message={withTool(failed)} onRetry={onRetry} />);
      await userEvent.click(retryOnCard(container)!);
      expect(onRetry).toHaveBeenCalledExactlyOnceWith('a1');
    });

    it.each([
      ['while the reply streams', 'streaming', vi.fn()],
      ['without onRetry', 'complete', undefined],
    ] as const)('is not on the card %s', (_case, status, onRetry) => {
      const { container } = renderIn('en', <Message message={withTool(failed, status)} onRetry={onRetry} />);
      expect(retryOnCard(container)).toBeNull();
    });
  });
});

describe('Message · approvals (T3.2)', () => {
  const decidedAt = '2026-12-12T14:14:00.000Z';
  const asked: Approval = { id: 'ap-1', requestReason: 'Scout wants to send this message to 3 candidates.' };
  const approved: Approval = { ...asked, decision: 'approved', decidedAt };
  const rejected: Approval = { ...asked, decision: 'rejected', reason: 'Wrong city.' };

  const call = (state: ToolState, approval?: Approval): HiwarToolPart => ({
    type: 'tool',
    id: 'call-1',
    name: 'send_outreach',
    state,
    input: { to: ['sara', 'noura'] },
    ...(approval && { approval }),
  });
  /** The en-approval reply as the adapter gives it: a few words, the call, and what follows it. */
  const withCall = (part: HiwarToolPart, status: HiwarStatus = 'complete'): HiwarMessage => ({
    id: 'a1',
    role: 'assistant',
    status,
    parts: [{ type: 'text', text: 'I drafted one message.' }, part, { type: 'text', text: 'Sending it now.' }],
  });
  /** Every card of the reply, in order, as `kind:state`. */
  const cards = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>('[data-hiwar="approval"], [data-hiwar="tool-call"]')].map(
      (card) => `${card.getAttribute('data-hiwar')}:${card.getAttribute('data-state')}`,
    );
  const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

  it.each([
    ['waits for a yes', call('awaiting-approval', asked), ['approval:pending']],
    ['was approved and is running', call('running', approved), ['approval:approved', 'tool-call:running']],
    ['was approved and finished', call('done', approved), ['approval:approved', 'tool-call:done']],
    ['was approved and failed', call('error', approved), ['approval:approved', 'tool-call:error']],
    ['was rejected', call('denied', rejected), ['approval:rejected']],
    ['runs without anyone asked (the server decided)', call('running'), ['tool-call:running']],
    ['finished without anyone asked', call('done'), ['tool-call:done']],
  ])('a call that %s shows: %j', (_case, part, expected) => {
    const { container } = renderIn('en', <Message message={withCall(part)} />);
    expect(cards(container)).toEqual(expected);
  });

  it('puts the request before the call, and both among the text in the order it came', () => {
    const { container } = renderIn('en', <Message message={withCall(call('done', approved))} />);
    const [request, run] = [...container.querySelectorAll('[data-hiwar="approval"], [data-hiwar="tool-call"]')] as [HTMLElement, HTMLElement];
    expect(request).toHaveAttribute('data-hiwar', 'approval');
    expect(screen.getByText('I drafted one message.').compareDocumentPosition(request)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(request.compareDocumentPosition(run)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(run.compareDocumentPosition(screen.getByText('Sending it now.'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('follows a request through its answer, in the same card: waiting, approved and running, then done', () => {
    const wrap = (message: HiwarMessage) => (
      <HiwarProvider locale="en">
        <Message message={message} onApprove={vi.fn()} onReject={vi.fn()} />
      </HiwarProvider>
    );
    const { container, rerender } = render(wrap(withCall(call('awaiting-approval', asked))));
    const card = container.querySelector('[data-hiwar="approval"]')!;
    expect(cards(container)).toEqual(['approval:pending']);

    rerender(wrap(withCall(call('running', approved), 'streaming')));
    expect(cards(container)).toEqual(['approval:approved', 'tool-call:running']);
    rerender(wrap(withCall(call('done', approved))));
    expect(cards(container)).toEqual(['approval:approved', 'tool-call:done']);
    // The same element all along: nothing was drawn again from scratch.
    expect(container.querySelector('[data-hiwar="approval"]')).toBe(card);
  });

  describe('answering', () => {
    it('gives the approval id to onApprove, and the id with the reason to onReject', async () => {
      const onApprove = vi.fn();
      const onReject = vi.fn();
      renderIn('en', <Message message={withCall(call('awaiting-approval', asked))} onApprove={onApprove} onReject={onReject} />);
      await press('Approve');
      expect(onApprove).toHaveBeenCalledExactlyOnceWith('ap-1');
      expect(onReject).not.toHaveBeenCalled();
    });

    it('sends a rejection with its reason', async () => {
      const onApprove = vi.fn();
      const onReject = vi.fn();
      renderIn('en', <Message message={withCall(call('awaiting-approval', asked))} onApprove={onApprove} onReject={onReject} />);
      await press('Reject');
      await userEvent.type(screen.getByRole('textbox', { name: 'Reason for rejecting (optional)' }), 'Wrong city.{Enter}');
      expect(onReject).toHaveBeenCalledExactlyOnceWith('ap-1', 'Wrong city.');
      expect(onApprove).not.toHaveBeenCalled();
    });

    it.each(['complete', 'stopped', 'error'] as const)('shows the buttons once the reply has ended, %s as well', (status) => {
      renderIn('en', <Message message={withCall(call('awaiting-approval', asked), status)} onApprove={vi.fn()} onReject={vi.fn()} />);
      expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    });

    it.each([
      ['while the reply streams', 'streaming', vi.fn(), vi.fn()],
      ['without handlers', 'complete', undefined, undefined],
      ['with only onApprove', 'complete', vi.fn(), undefined],
      ['with only onReject', 'complete', undefined, vi.fn()],
    ] as const)('shows the request and nothing to press %s', (_case, status, onApprove, onReject) => {
      const { container } = renderIn(
        'en',
        <Message message={withCall(call('awaiting-approval', asked), status)} onApprove={onApprove} onReject={onReject} />,
      );
      expect(cards(container)).toEqual(['approval:pending']);
      expect(screen.getByText(asked.requestReason!)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    });

    // One handler changes and the other stays the same function, so each comparison in the memo is
    // tested alone: with the other handler changing too, the other comparison would draw it again.
    it.each(['onApprove', 'onReject'] as const)(
      'calls the %s it is given now: a message that has not changed is not drawn again, a handler that has is',
      async (changing) => {
        const message = withCall(call('awaiting-approval', asked));
        const first = vi.fn();
        const latest = vi.fn();
        const unchanged = vi.fn();
        const wrap = (handler: typeof first) => (
          <HiwarProvider locale="en">
            <Message
              message={message}
              onApprove={changing === 'onApprove' ? handler : unchanged}
              onReject={changing === 'onReject' ? handler : unchanged}
            />
          </HiwarProvider>
        );
        const { rerender } = render(wrap(first));
        rerender(wrap(latest));
        if (changing === 'onApprove') {
          await press('Approve');
          expect(latest).toHaveBeenCalledExactlyOnceWith('ap-1');
        } else {
          await press('Reject');
          await userEvent.type(screen.getByRole('textbox', { name: 'Reason for rejecting (optional)' }), 'Wrong city.{Enter}');
          expect(latest).toHaveBeenCalledExactlyOnceWith('ap-1', 'Wrong city.');
        }
        expect(first).not.toHaveBeenCalled();
        expect(unchanged).not.toHaveBeenCalled();
      },
    );

    it('moves focus to the result in the same card once the answer arrives', async () => {
      const wrap = (message: HiwarMessage) => (
        <HiwarProvider locale="en">
          <Message message={message} onApprove={vi.fn()} onReject={vi.fn()} />
        </HiwarProvider>
      );
      const { container, rerender } = render(wrap(withCall(call('awaiting-approval', asked))));
      await press('Approve');
      rerender(wrap(withCall(call('running', approved), 'streaming')));
      expect(container.querySelector('[data-hiwar="approval-result"]')).toHaveFocus();
    });
  });
});

describe('Message · onEdit (T4.1)', () => {
  it('gives a user message an Edit button, and sends the new text with the message id', async () => {
    const onEdit = vi.fn();
    const events = userEvent.setup();
    renderIn('en', <Message message={user('Which city?')} onEdit={onEdit} />);
    await events.click(screen.getByRole('button', { name: 'Edit' }));
    await events.type(screen.getByRole('textbox'), ' In Spain.{Enter}');
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('u1', 'Which city? In Spain.');
  });

  it('is ignored by an assistant reply: no Edit under it', () => {
    renderIn('en', <Message message={reply('complete', 'A reply.')} onEdit={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('calls the onEdit it is given now: a message that has not changed is not drawn again, a handler that has is', async () => {
    const first = vi.fn();
    const latest = vi.fn();
    const events = userEvent.setup();
    const ui = (onEdit: (id: string, text: string) => void) => (
      <HiwarProvider locale="en">
        <Message message={user('Which city?')} onEdit={onEdit} />
      </HiwarProvider>
    );
    const { rerender } = render(ui(first));
    rerender(ui(latest));
    await events.click(screen.getByRole('button', { name: 'Edit' }));
    await events.type(screen.getByRole('textbox'), ' Now.{Enter}');
    expect(latest).toHaveBeenCalledExactlyOnceWith('u1', 'Which city? Now.');
    expect(first).not.toHaveBeenCalled();
  });
});
