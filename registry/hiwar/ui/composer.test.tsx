import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { createStrings } from '../core/strings';
import type { HiwarChat, Locale } from '../core/types';
import { Composer, type ComposerProps } from './composer';
import { HiwarProvider } from './hiwar-provider';

type Status = HiwarChat['status'];

function setup({ locale = 'en', status = 'idle', ...props }: { locale?: Locale; status?: Status } & Partial<ComposerProps> = {}) {
  const onSend = vi.fn<(text: string) => void>();
  const onStop = vi.fn<() => void>();
  const strings = createStrings(locale);
  const ui = (next: Status) => (
    <HiwarProvider locale={locale}>
      <Composer status={next} onSend={onSend} onStop={onStop} {...props} />
    </HiwarProvider>
  );
  const view = render(ui(status));
  return {
    user: userEvent.setup(),
    onSend,
    onStop,
    strings,
    box: () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: props.placeholder ?? strings.composerPlaceholder }),
    sendButton: () => screen.queryByRole('button', { name: strings.send }),
    stopButton: () => screen.queryByRole('button', { name: strings.stop }),
    setStatus: (next: Status) => view.rerender(ui(next)),
    view,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Composer · sending', () => {
  it('keeps Send disabled until there is text; whitespace alone is not text', async () => {
    const { user, box, sendButton } = setup();
    expect(sendButton()).toBeDisabled();
    await user.type(box(), '   ');
    expect(sendButton()).toBeDisabled();
    await user.type(box(), 'Hi');
    expect(sendButton()).toBeEnabled();
  });

  it('sends on Enter without the outer whitespace, then empties the box and keeps focus there', async () => {
    const { user, box, onSend } = setup();
    await user.type(box(), '  What does useEffect return?  {Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('What does useEffect return?');
    expect(box()).toHaveValue('');
    expect(box()).toHaveFocus();
  });

  it('adds a line on Shift+Enter; Enter then sends both lines', async () => {
    const { user, box, onSend } = setup();
    await user.type(box(), 'first line{Shift>}{Enter}{/Shift}second line');
    expect(box()).toHaveValue('first line\nsecond line');
    expect(onSend).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('first line\nsecond line');
  });

  it('does nothing on Enter in an empty box, not even a new line', async () => {
    const { user, box, onSend } = setup();
    await user.click(box());
    await user.keyboard('{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    expect(box()).toHaveValue('');
  });

  it('sends with the Send button too, and puts focus back in the box', async () => {
    const { user, box, sendButton, onSend } = setup();
    await user.type(box(), 'Hi');
    await user.click(sendButton()!);
    expect(onSend).toHaveBeenCalledExactlyOnceWith('Hi');
    expect(box()).toHaveValue('');
    expect(box()).toHaveFocus();
  });

  it('can start with text in it', () => {
    const { box, sendButton } = setup({ defaultValue: 'مسودة سؤال' });
    expect(box()).toHaveValue('مسودة سؤال');
    expect(sendButton()).toBeEnabled();
  });

  it.each([
    ['ar', 'اسأل عن أي شيء…', 'إرسال', 'اضغط Enter للإرسال · Shift+Enter لسطر جديد'],
    ['en', 'Ask anything…', 'Send', 'Enter to send · Shift+Enter for a new line'],
  ] as const)('%s: names the box and Send, and describes the box with the keyboard hint', (locale, name, send, hint) => {
    setup({ locale });
    expect(screen.getByRole('textbox', { name })).toHaveAccessibleDescription(hint);
    expect(screen.getByRole('button', { name: send })).toBeInTheDocument();
  });

  it('takes its name from a custom placeholder', () => {
    const { box } = setup({ placeholder: 'Ask about any lesson…' });
    expect(box()).toHaveAttribute('placeholder', 'Ask about any lesson…');
  });
});

describe('Composer · IME composition never sends', () => {
  it.each([
    ['Chrome and Firefox flag the keydown', { isComposing: true }, false],
    ['the composition started and has not ended', {}, true],
    ['Safari ended the composition first, but keyCode is 229', { keyCode: 229 }, false],
  ])('%s', async (_, keydown, started) => {
    const { user, box, onSend } = setup({ locale: 'en' });
    await user.type(box(), 'nihao');
    if (started) fireEvent.compositionStart(box());
    fireEvent.keyDown(box(), { key: 'Enter', ...keydown });
    expect(onSend).not.toHaveBeenCalled();

    fireEvent.compositionEnd(box());
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onSend).toHaveBeenCalledExactlyOnceWith('nihao');
  });
});

describe('Composer · while a reply streams', () => {
  it('shows Stop instead of Send, without the keyboard hint', () => {
    const { box, sendButton, stopButton, strings } = setup({ status: 'streaming' });
    expect(sendButton()).toBeNull();
    expect(stopButton()).toBeEnabled();
    expect(screen.queryByText(strings.enterToSend)).toBeNull();
    expect(box()).not.toHaveAttribute('aria-describedby');
  });

  it.each([
    ['ar', 'إيقاف'],
    ['en', 'Stop'],
  ] as const)('%s: Stop is labelled %s', (locale, label) => {
    setup({ locale, status: 'streaming' });
    expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
  });

  it('stops the reply and puts focus back in the box', async () => {
    const { user, box, stopButton, onStop } = setup({ status: 'streaming' });
    await user.click(stopButton()!);
    expect(onStop).toHaveBeenCalledOnce();
    expect(box()).toHaveFocus();
  });

  it.each([
    ['Stop, when the reply ends', 'streaming', 'idle'],
    ['Send, when a reply starts from elsewhere', 'idle', 'streaming'],
  ] as const)('moves keyboard focus to the box when the button going away has it: %s', (_, from, to) => {
    const { box, setStatus } = setup({ status: from, defaultValue: 'Hi' });
    screen.getByRole('button').focus();
    setStatus(to);
    expect(box()).toHaveFocus();
  });

  it('leaves focus alone when it is somewhere else as the reply ends', () => {
    const { box, setStatus } = setup({ status: 'streaming' });
    const elsewhere = document.body.appendChild(document.createElement('button'));
    onTestFinished(() => elsewhere.remove());
    elsewhere.focus();
    const boxFocused = vi.fn();
    box().addEventListener('focus', boxFocused);
    setStatus('idle');
    expect(elsewhere).toHaveFocus();
    // Not even for a moment. React puts focus back where it was before a render, so a stray focus()
    // would only show as focus and blur events on the box, which a screen reader can announce.
    expect(boxFocused).not.toHaveBeenCalled();
  });

  it('lets you type the next question, but Enter waits for the reply to end', async () => {
    const { user, box, onSend, setStatus } = setup({ status: 'streaming' });
    await user.type(box(), 'and in React 18?{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    expect(box()).toHaveValue('and in React 18?');

    setStatus('idle');
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('and in React 18?');
  });

  it('ignores a Stop click right after sending: the second click of a double-click on Send', async () => {
    let now = 10_000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const { user, box, sendButton, stopButton, onStop, setStatus } = setup();
    await user.type(box(), 'Hi');
    await user.click(sendButton()!);
    setStatus('streaming');

    now += 150;
    await user.click(stopButton()!);
    expect(onStop).not.toHaveBeenCalled();

    now += 400;
    await user.click(stopButton()!);
    expect(onStop).toHaveBeenCalledOnce();
  });

  it('sends normally after a failed reply', async () => {
    const { user, box, onSend } = setup({ status: 'error' });
    await user.type(box(), 'try again{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('try again');
  });
});

describe('Composer · direction', () => {
  it.each([
    ['en', '', 'ltr'],
    ['ar', '', 'rtl'],
    ['en', 'كيف أستخدم useEffect؟', 'rtl'],
    ['ar', 'How do I use useEffect?', 'ltr'],
    // dir="auto" would take the first letter and say LTR (AUDIT R2).
    ['en', 'React هي مكتبة لبناء الواجهات', 'rtl'],
    ['ar', '123 + 456', 'rtl'],
  ] as const)('%s UI, typing %j: the box is %s', async (locale, typed, expected) => {
    const { user, box } = setup({ locale });
    if (typed) await user.type(box(), typed);
    expect(box()).toHaveAttribute('dir', expected);
  });

  it('lays itself out in the UI direction and language, whatever is typed', async () => {
    const { user, box, view } = setup({ locale: 'ar' });
    await user.type(box(), 'Hello');
    const form = view.container.querySelector('[data-hiwar="composer"]')!;
    expect(form).toHaveAttribute('dir', 'rtl');
    expect(form).toHaveAttribute('lang', 'ar');
  });
});

describe('Composer · height', () => {
  it('measures the box where CSS field-sizing is not supported', async () => {
    vi.stubGlobal('CSS', { supports: () => false });
    vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockReturnValue(72);
    const { user, box } = setup();
    await user.type(box(), 'three{Shift>}{Enter}{/Shift}short{Shift>}{Enter}{/Shift}lines');
    expect(box().style.height).toBe('72px');
  });

  it('leaves the height to CSS where field-sizing is supported', async () => {
    vi.stubGlobal('CSS', { supports: (property: string, value: string) => property === 'field-sizing' && value === 'content' });
    const { user, box } = setup();
    await user.type(box(), 'text');
    expect(box().style.height).toBe('');
  });
});
