import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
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

function renderThread(locale: Locale, messages: HiwarMessage[]) {
  const ui = (next: HiwarMessage[]) => (
    <HiwarProvider locale={locale}>
      <Thread messages={next} empty={<p>ابدأ بسؤال</p>} />
    </HiwarProvider>
  );
  const view = render(ui(messages));
  return { ...view, update: (next: HiwarMessage[]) => view.rerender(ui(next)) };
}

const announced = () => screen.getByRole('status').textContent;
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
