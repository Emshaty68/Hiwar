import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { HiwarToolPart, Locale, ToolState } from '../core/types';
import { HiwarProvider } from './hiwar-provider';
import { ToolCallCard } from './tool-call-card';

const input = { query: 'دالة التنظيف في useEffect', limit: 3 };
const inputText = '{\n  "query": "دالة التنظيف في useEffect",\n  "limit": 3\n}';
const output = { results: [{ title: 'الدرس 4: التأثيرات الجانبية' }] };
const outputText = '{\n  "results": [\n    {\n      "title": "الدرس 4: التأثيرات الجانبية"\n    }\n  ]\n}';

const call = (state: ToolState, extra: Partial<HiwarToolPart> = {}): HiwarToolPart => ({
  type: 'tool',
  id: 'call-1',
  name: 'searchLessons',
  state,
  input,
  ...extra,
});

const renderIn = (locale: Locale, ui: ReactElement) => render(<HiwarProvider locale={locale}>{ui}</HiwarProvider>);
const card = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-hiwar="tool-call"]')!;
const header = () => screen.getByRole('button', { name: /searchLessons/ });
/** The code boxes, in order: the input, then the result. */
const boxes = (container: HTMLElement) => [...container.querySelectorAll('pre')].map((box) => box.textContent);

describe('ToolCallCard · states', () => {
  it.each([
    // [state, what the call carries, Arabic chip, English chip, starts open]
    ['input-streaming', { input: { query: 'دا' } }, 'جارٍ التنفيذ', 'Running', true],
    ['running', {}, 'جارٍ التنفيذ', 'Running', true],
    ['done', { output }, 'اكتمل', 'Done', false],
    ['error', { errorText: 'Timed out' }, 'فشل', 'Failed', true],
  ] as const)('%s: the chip says %s / %s, and the card starts open: %s', (state, extra, arChip, enChip, startsOpen) => {
    for (const [locale, chip] of [
      ['ar', arChip],
      ['en', enChip],
    ] as const) {
      const { container, unmount } = renderIn(locale, <ToolCallCard part={call(state, extra)} />);
      expect(card(container)).toHaveAttribute('data-state', state);
      expect(header()).toHaveTextContent('searchLessons');
      expect(header()).toHaveTextContent(chip);
      expect(header()).toHaveAttribute('aria-expanded', String(startsOpen));
      unmount();
    }
  });

  it.each([
    ['ar', 'المدخلات', 'بانتظار النتيجة…'],
    ['en', 'Input', 'Waiting for result…'],
  ] as const)('%s, running: the input as it has arrived, and the wait for the result', (locale, inputLabel, waiting) => {
    const { container, rerender } = renderIn(locale, <ToolCallCard part={call('input-streaming', { input: { query: 'دال' } })} />);
    expect(screen.getByText(inputLabel)).toBeInTheDocument();
    expect(boxes(container)).toEqual(['{\n  "query": "دال"\n}']);
    expect(screen.getByText(waiting)).toBeInTheDocument();

    rerender(
      <HiwarProvider locale={locale}>
        <ToolCallCard part={call('running')} />
      </HiwarProvider>,
    );
    expect(boxes(container)).toEqual([inputText]);
    expect(screen.getByText(waiting)).toBeInTheDocument();
  });

  it('running, before any of the input has arrived: only the wait', () => {
    const { container } = renderIn('en', <ToolCallCard part={call('input-streaming', { input: undefined })} />);
    expect(boxes(container)).toEqual([]);
    expect(screen.queryByText('Input')).toBeNull();
    expect(screen.getByText('Waiting for result…')).toBeInTheDocument();
  });

  it.each([
    ['ar', 'المدخلات', 'النتيجة'],
    ['en', 'Input', 'Result'],
  ] as const)('%s, done: the input and the result, once opened; the wait is over', async (locale, inputLabel, resultLabel) => {
    const { container } = renderIn(locale, <ToolCallCard part={call('done', { output })} />);
    expect(boxes(container)).toEqual([]);
    expect(screen.queryByText(inputLabel)).toBeNull();

    await userEvent.click(header());
    expect(screen.getByText(inputLabel)).toBeInTheDocument();
    expect(screen.getByText(resultLabel)).toBeInTheDocument();
    expect(boxes(container)).toEqual([inputText, outputText]);
    expect(screen.queryByText(/Waiting|بانتظار/)).toBeNull();
  });

  it('done: a result that is a string shows as it is; one that is missing shows no result at all', () => {
    const text = renderIn('en', <ToolCallCard part={call('done', { output: 'Found 3 lessons' })} defaultOpen />);
    expect(boxes(text.container)).toEqual([inputText, 'Found 3 lessons']);
    text.unmount();

    const none = renderIn('en', <ToolCallCard part={call('done')} defaultOpen />);
    expect(boxes(none.container)).toEqual([inputText]);
    expect(screen.queryByText('Result')).toBeNull();
  });

  it('done: a result of null is a result, and shows', () => {
    const { container } = renderIn('en', <ToolCallCard part={call('done', { output: null })} defaultOpen />);
    expect(boxes(container)).toEqual([inputText, 'null']);
  });

  it('error: the input and the tool’s own error text, and no result', () => {
    const { container } = renderIn('en', <ToolCallCard part={call('error', { errorText: 'Search service timed out after 10 s' })} />);
    expect(boxes(container)).toEqual([inputText]);
    const error = screen.getByText('Search service timed out after 10 s');
    expect(error).toHaveAttribute('dir', 'auto');
    expect(screen.queryByText('Result')).toBeNull();
  });

  it('error: no error box when the call has no error text, nor in a state that did not fail', () => {
    const noText = renderIn('en', <ToolCallCard part={call('error')} />);
    expect(noText.container.querySelector('[dir="auto"]')).toBeNull();
    noText.unmount();

    const done = renderIn('en', <ToolCallCard part={call('done', { output, errorText: 'left over' })} defaultOpen />);
    expect(screen.queryByText('left over')).toBeNull();
    done.unmount();
  });

  it('a result shows only once the call is done: not one left on a call that runs or has failed', () => {
    for (const part of [
      call('input-streaming', { output }),
      call('running', { output }),
      call('error', { output, errorText: 'Timed out' }),
    ]) {
      const { container, unmount } = renderIn('en', <ToolCallCard part={part} defaultOpen />);
      expect(boxes(container)).toEqual([inputText]);
      expect(screen.queryByText('Result')).toBeNull();
      unmount();
    }
  });

  it.each(['awaiting-approval', 'denied'] as const)('%s: draws nothing, since the ApprovalCard is T3.2’s', (state) => {
    const { container } = renderIn('en', <ToolCallCard part={call(state, { output })} defaultOpen />);
    expect(container).toBeEmptyDOMElement();
  });

  it('a call with nothing to show has no body to open: its header is a plain row', () => {
    const { container } = renderIn('en', <ToolCallCard part={call('done', { input: undefined })} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(card(container)).toHaveTextContent('searchLessons');
    expect(card(container)).toHaveTextContent('Done');
    expect(container.querySelector('svg.lucide-chevron-down')).toBeNull();
  });
});

describe('ToolCallCard · opening and closing', () => {
  it('the header opens and closes the body, and says which: aria-expanded, aria-controls', async () => {
    const user = userEvent.setup();
    const { container } = renderIn('en', <ToolCallCard part={call('done', { output })} />);
    expect(header()).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('pre')).toBeNull();

    await user.click(header());
    expect(header()).toHaveAttribute('aria-expanded', 'true');
    const body = container.querySelector('pre')!.parentElement!;
    expect(header()).toHaveAttribute('aria-controls', body.id);
    expect(body.id).not.toBe('');

    await user.click(header());
    expect(header()).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('pre')).toBeNull();
  });

  it.each([
    ['Enter', '{Enter}'],
    ['Space', ' '],
  ])('%s on the focused header opens and closes it', async (_key, keys) => {
    const user = userEvent.setup();
    renderIn('en', <ToolCallCard part={call('done', { output })} />);
    await user.tab();
    expect(header()).toHaveFocus();

    await user.keyboard(keys);
    expect(header()).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard(keys);
    expect(header()).toHaveAttribute('aria-expanded', 'false');
    expect(header()).toHaveFocus();
  });

  it('defaultOpen decides where the card starts, for any state', () => {
    const open = renderIn('en', <ToolCallCard part={call('done', { output })} defaultOpen />);
    expect(header()).toHaveAttribute('aria-expanded', 'true');
    open.unmount();

    for (const part of [call('running'), call('error', { errorText: 'x' })]) {
      const closed = renderIn('en', <ToolCallCard part={part} defaultOpen={false} />);
      expect(header()).toHaveAttribute('aria-expanded', 'false');
      closed.unmount();
    }
  });

  describe('a call that changes state while on screen', () => {
    const wrap = (part: HiwarToolPart, defaultOpen?: boolean) => (
      <HiwarProvider locale="en">
        <ToolCallCard part={part} defaultOpen={defaultOpen} />
      </HiwarProvider>
    );

    it('closes itself when it finishes, since a finished call starts closed', () => {
      const { rerender } = render(wrap(call('running')));
      expect(header()).toHaveAttribute('aria-expanded', 'true');
      rerender(wrap(call('done', { output })));
      expect(header()).toHaveAttribute('aria-expanded', 'false');
    });

    it('stays as the person left it: open once they opened it…', async () => {
      const user = userEvent.setup();
      const { rerender } = render(wrap(call('running')));
      await user.click(header()); // closes it
      await user.click(header()); // opens it again, by choice
      rerender(wrap(call('done', { output })));
      expect(header()).toHaveAttribute('aria-expanded', 'true');
    });

    it('…and closed once they closed it, even if it then fails', async () => {
      const user = userEvent.setup();
      const { rerender } = render(wrap(call('running')));
      await user.click(header());
      rerender(wrap(call('error', { errorText: 'Timed out' })));
      expect(header()).toHaveAttribute('aria-expanded', 'false');
    });

    it('does not close itself when defaultOpen says to stay open', () => {
      const { rerender } = render(wrap(call('running'), true));
      rerender(wrap(call('done', { output }), true));
      expect(header()).toHaveAttribute('aria-expanded', 'true');
    });
  });
});

describe('ToolCallCard · code is LTR in an Arabic UI (D14)', () => {
  const effectiveDir = (el: Element | null) => el?.closest('[dir]')?.getAttribute('dir');

  it('keeps the name, the input and the result LTR, while the labels follow the UI', () => {
    // In an RTL thread: Thread sets dir on its root, the card sets none of its own.
    const { container } = renderIn(
      'ar',
      <div dir="rtl">
        <ToolCallCard part={call('done', { output })} defaultOpen />
      </div>,
    );
    const code = [...container.querySelectorAll('pre')];
    expect(code).toHaveLength(2);
    expect(code.map(effectiveDir)).toEqual(['ltr', 'ltr']);
    expect(effectiveDir(screen.getByText('searchLessons'))).toBe('ltr');
    expect(effectiveDir(screen.getByText('المدخلات'))).toBe('rtl');
    expect(effectiveDir(screen.getByText('النتيجة'))).toBe('rtl');
  });
});

describe('ToolCallCard · Retry', () => {
  const failed = call('error', { errorText: 'Timed out' });

  it.each([
    ['ar', 'إعادة المحاولة'],
    ['en', 'Retry'],
  ] as const)('%s: a failed call shows Retry, and pressing it asks for the reply again', async (locale, name) => {
    const onRetry = vi.fn();
    renderIn(locale, <ToolCallCard part={failed} onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', { name }));
    // No arguments: not the click event.
    expect(onRetry).toHaveBeenCalledExactlyOnceWith();
  });

  it('is in the body, after the error', () => {
    const { container } = renderIn('en', <ToolCallCard part={failed} onRetry={vi.fn()} />);
    const body = container.querySelector('pre')!.parentElement!;
    expect(body).toContainElement(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByText('Timed out').compareDocumentPosition(screen.getByRole('button', { name: 'Retry' }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('is not there without onRetry', () => {
    renderIn('en', <ToolCallCard part={failed} />);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it.each(['input-streaming', 'running', 'done'] as const)('is not there while the call is %s', (state) => {
    renderIn('en', <ToolCallCard part={call(state, { output })} onRetry={vi.fn()} defaultOpen />);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('goes away with the body when the card is closed', async () => {
    renderIn('en', <ToolCallCard part={failed} onRetry={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    await userEvent.click(header());
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('alone in an error that has no text and no input: the body is Retry', () => {
    const { container } = renderIn('en', <ToolCallCard part={call('error', { input: undefined })} onRetry={vi.fn()} />);
    expect(boxes(container)).toEqual([]);
    expect(within(card(container)).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
