import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { fixtures } from '@/fixtures';
import { createStrings } from '../core/strings';
import type { Dir, HiwarMessage, HiwarStatus, Locale } from '../core/types';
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
