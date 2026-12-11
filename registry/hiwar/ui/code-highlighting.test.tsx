import type { HighlightResult } from '@streamdown/code';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fixtures } from '@/fixtures';
import { createStrings } from '../core/strings';

// Counts loads of the module that brings Shiki in: a static import in markdown.tsx would count
// one as soon as Markdown loads. Vitest keeps a mocked module for the whole file, so a failed
// load is played where Markdown reads the plugin: the next `failing` reads throw, as a lost
// network would make the import fail.
const loads = vi.hoisted(() => ({ count: 0, failing: 0 }));
vi.mock('./code-highlighting', async (importOriginal) => {
  loads.count += 1;
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    get codePlugin() {
      if (loads.failing > 0) {
        loads.failing -= 1;
        throw new Error('Failed to fetch dynamically imported module');
      }
      return actual.codePlugin;
    },
  };
});

/** Markdown as a fresh page gets it: Markdown keeps the loaded highlighter for the whole page. */
async function freshMarkdown() {
  vi.resetModules();
  Object.assign(loads, { count: 0, failing: 0 });
  return (await import('./markdown')).Markdown;
}

const en = createStrings('en');
// Shiki itself loads for real. With nothing cached, as on every CI run, that can take longer than
// Vitest's 5 s default: every wait on it allows LOAD_MS, and each test a little more than that.
const LOAD_MS = 15_000;
const reply = 'Here it is:\n\n```ts\nconst id = 1; // an id\n```';
const CODE = 'var(--code-foreground)';
const COMMENT = 'var(--muted-foreground)';
/**
 * The colour of each of the code's tokens: `inherit` while Streamdown shows the code plain, Hiwar's
 * colours once Shiki's tokens arrive. The loading tests wait for those, not for the comment's:
 * Shiki stops colouring a line once it has spent 500 ms on it, and the first line it colours also
 * compiles the grammar. On a busy machine the comment can be left in the code colour, and nothing
 * colours it again. The last test checks the colours themselves, with Shiki's clock stopped.
 */
const colours = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('code > span > span')].map((token) => token.style.getPropertyValue('--sdm-c'));

// Streamdown follows code as it streams with Element.scrollTo, which jsdom doesn't have.
Element.prototype.scrollTo = vi.fn();

describe('code highlighting loads lazily (T2.1)', () => {
  it('not for a reply without code; as soon as a code fence arrives', async () => {
    const Markdown = await freshMarkdown();
    const { container, rerender } = render(<Markdown strings={en}>{fixtures['en-basic'].reply}</Markdown>);
    // Nothing to wait for if it works: give a wrongly started import time to show up.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(loads.count).toBe(0);

    // The fence is still open: highlighting starts while the code streams.
    rerender(
      <Markdown strings={en} streaming>
        {reply.slice(0, -4)}
      </Markdown>,
    );
    await waitFor(() => expect(loads.count).toBe(1));
    await waitFor(() => expect(colours(container)).toContain(CODE), { timeout: LOAD_MS });
  }, LOAD_MS + 5_000);

  it('if loading fails, the code stays plain and the next reply with code tries again', async () => {
    const Markdown = await freshMarkdown();
    loads.failing = 1;
    const first = render(<Markdown strings={en}>{reply}</Markdown>);
    await waitFor(() => expect(loads.failing).toBe(0), { timeout: LOAD_MS }); // the first load, when this test runs alone
    await new Promise((resolve) => setTimeout(resolve)); // let the failure land
    expect(colours(first.container), 'not highlighted').toEqual(['inherit']);
    expect(first.container.querySelector('code')?.textContent).toContain('const id = 1; // an id');
    first.unmount();

    const { container } = render(<Markdown strings={en}>{reply}</Markdown>);
    await waitFor(() => expect(colours(container)).toContain(CODE), { timeout: LOAD_MS });
  }, LOAD_MS + 5_000);

  it('colours comments in secondary text and the rest in code text, light and dark', async () => {
    const { codePlugin } = await vi.importActual<typeof import('./code-highlighting')>('./code-highlighting');
    const highlight = (code: string) =>
      new Promise<HighlightResult>((resolve) => {
        const cached = codePlugin.highlight({ code, language: 'ts', themes: codePlugin.getThemes() }, resolve);
        if (cached) resolve(cached);
      });
    await highlight('let warm = 0;'); // loads Shiki and the grammar first

    // Shiki times each line with Date.now. Stop the clock while it colours this one: nothing else
    // runs until the result arrives, and a busy machine can't cut the line short.
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const { tokens } = await highlight('const ok = 2; // all good');
      expect(tokens.flat().map(({ content, htmlStyle }) => [content, htmlStyle?.color, htmlStyle?.['--shiki-dark']])).toEqual([
        ['const ok = 2; ', CODE, CODE],
        ['// all good', COMMENT, COMMENT],
      ]);
    } finally {
      clock.mockRestore();
    }
  }, LOAD_MS + 5_000);
});
