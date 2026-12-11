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
