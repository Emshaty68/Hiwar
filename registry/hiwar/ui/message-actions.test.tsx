import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckIcon, CopyIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtures } from '@/fixtures';
import { copyText } from '../core/copy-text';
import { createStrings } from '../core/strings';
import type { HiwarMessage, HiwarPart, HiwarStatus, Locale } from '../core/types';
import { HiwarProvider } from './hiwar-provider';
import { COPIED_MS, MessageActions } from './message-actions';

const text = (value: string): HiwarPart => ({ type: 'text', text: value });
const reply = (status: HiwarStatus, parts: HiwarPart[] = []): HiwarMessage => ({ id: 'a1', role: 'assistant', status, parts });

// The ar-citations fixture as the adapter turns it into a message: sources first, then the text.
const cited = reply('complete', [
  { type: 'source', index: 1, id: 'src-1', title: 'useEffect – React', url: 'https://react.dev/reference/react/useEffect' },
  { type: 'source', index: 2, id: 'src-2', title: 'الدرس 4: التأثيرات الجانبية', url: 'https://example.com/lessons/4' },
  text(fixtures['ar-citations'].reply),
]);

const renderIn = (locale: Locale, ui: ReactElement) => render(<HiwarProvider locale={locale}>{ui}</HiwarProvider>);

/** The buttons in order, by name: an icon button's label, else its text. */
const buttons = () => screen.queryAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent);

/** An icon as it renders on its own, to tell which one a button shows. */
const iconMarkup = (icon: ReactElement) => {
  const { container, unmount } = render(icon);
  const markup = container.innerHTML;
  unmount();
  return markup;
};

describe('MessageActions · which buttons a reply gets', () => {
  it.each([
    // [status, has text, given onRetry, buttons]
    ['complete', true, false, ['Copy']],
    ['complete', true, true, ['Copy', 'Retry']],
    ['streaming', true, true, []],
    ['streaming', false, true, []],
    ['stopped', true, true, ['Copy', 'Retry']],
    ['stopped', false, true, ['Retry']],
    ['error', true, true, ['Copy', 'Retry']],
    ['error', false, true, ['Retry']],
    ['error', false, false, []],
  ] as const)('%s, with text: %s, with onRetry: %s → %j', (status, withText, withRetry, expected) => {
    const message = reply(status, withText ? [text('Part of a reply')] : []);
    const { container } = renderIn('en', <MessageActions message={message} onRetry={withRetry ? vi.fn() : undefined} />);
    expect(buttons()).toEqual(expected);
    if (expected.length === 0) expect(container).toBeEmptyDOMElement();
  });

  it('has nothing to copy in a reply of whitespace and other parts', () => {
    renderIn('en', <MessageActions message={reply('complete', [text(' \n '), { type: 'tool', id: 'c1', name: 'x', state: 'done' }])} />);
    expect(buttons()).toEqual([]);
  });

  it.each([
    ['ar', ['نسخ', 'إعادة المحاولة', 'مصدران']],
    ['en', ['Copy', 'Retry', '2 sources']],
  ] as const)('%s: Copy, Retry, then the sources chip, in one row (Figma: MessageActions)', (locale, expected) => {
    renderIn(locale, <MessageActions message={cited} onRetry={vi.fn()} />);
    expect(buttons()).toEqual(expected);
    const [copy, retry, chip] = screen.getAllByRole('button');
    expect(copy!.parentElement).toBe(chip!.parentElement);
    expect(retry!.parentElement).toBe(chip!.parentElement);
  });

  it('shows the sources chip while the reply streams; Copy and Retry wait for it to end', () => {
    renderIn('en', <MessageActions message={{ ...cited, status: 'streaming' }} onRetry={vi.fn()} />);
    expect(buttons()).toEqual(['2 sources']);
  });
});

describe('MessageActions · Retry', () => {
  it('asks for this reply again', async () => {
    const onRetry = vi.fn();
    renderIn('en', <MessageActions message={reply('error', [text('Part of a reply')])} onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledExactlyOnceWith('a1');
  });
});

describe('MessageActions · sources', () => {
  it('the chip shows and hides the list of sources, under the row', async () => {
    const user = userEvent.setup();
    renderIn('en', <MessageActions message={cited} />);
    const chip = screen.getByRole('button', { name: '2 sources' });
    expect(chip).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list')).toBeNull();

    await user.click(chip);
    expect(chip).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByRole('list');
    expect(chip).toHaveAttribute('aria-controls', list.id);
    expect(list.previousElementSibling).toContainElement(chip);
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'useEffect – React',
      'الدرس 4: التأثيرات الجانبية',
    ]);

    await user.click(chip);
    expect(screen.queryByRole('list')).toBeNull();
  });
});

describe('MessageActions · Copy', () => {
  // jsdom has no clipboard: each test gives navigator its own, and the original comes back after.
  const original = Object.getOwnPropertyDescriptor(window.navigator, 'clipboard');
  let writeText: ReturnType<typeof vi.fn<(data: string) => Promise<void>>>;
  const setClipboard = (clipboard: Pick<Clipboard, 'writeText'> | undefined) =>
    Object.defineProperty(window.navigator, 'clipboard', { configurable: true, value: clipboard });

  beforeEach(() => {
    writeText = vi.fn<(data: string) => Promise<void>>().mockResolvedValue(undefined);
    setClipboard({ writeText });
  });
  afterEach(() => {
    vi.useRealTimers();
    if (original) Object.defineProperty(window.navigator, 'clipboard', original);
    else Reflect.deleteProperty(window.navigator, 'clipboard');
  });

  const press = async (button: HTMLElement) => {
    fireEvent.click(button);
    await act(async () => {}); // the clipboard answers in a promise
  };
  const copied = () => screen.getByRole('status').textContent;

  it('puts the reply’s markdown on the clipboard, its sources listed at the end', async () => {
    renderIn('ar', <MessageActions message={cited} />);
    await press(screen.getByRole('button', { name: 'نسخ' }));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(copyText(cited.parts, createStrings('ar')));
  });

  it(`shows a check and says "Copied" for ${COPIED_MS} ms; a second copy starts the time again`, async () => {
    vi.useFakeTimers();
    const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
    renderIn('ar', <MessageActions message={reply('complete', [text('رد.')])} />);
    const copy = screen.getByRole('button', { name: 'نسخ' });
    const showsCheck = () => copy.innerHTML === iconMarkup(<CheckIcon aria-hidden />);
    expect(copy.innerHTML).toBe(iconMarkup(<CopyIcon aria-hidden />));
    expect(copied()).toBe('');

    await press(copy);
    expect(showsCheck()).toBe(true);
    expect(copied()).toBe('تم النسخ');
    expect(copy).toHaveAccessibleName('نسخ');

    await wait(COPIED_MS - 500);
    await press(copy);
    await wait(COPIED_MS - 1);
    expect(showsCheck()).toBe(true);
    expect(copied()).toBe('تم النسخ');
    await wait(1);
    expect(showsCheck()).toBe(false);
    expect(copied()).toBe('');
  });

  it.each([
    ['refuses', () => setClipboard({ writeText: vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')) })],
    ['is missing (an insecure page)', () => setClipboard(undefined)],
  ])('changes nothing, and throws nothing, when the clipboard %s', async (_case, breakClipboard) => {
    breakClipboard();
    renderIn('en', <MessageActions message={reply('complete', [text('A reply.')])} />);
    const copy = screen.getByRole('button', { name: 'Copy' });
    await press(copy);
    expect(copy.innerHTML).toBe(iconMarkup(<CopyIcon aria-hidden />));
    expect(copied()).toBe('');
  });
});
