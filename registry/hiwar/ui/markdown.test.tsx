import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtures } from '@/fixtures';
import { createStrings } from '../core/strings';
import { isTrustedLink, Markdown } from './markdown';

const ar = createStrings('ar');
const en = createStrings('en');

afterEach(() => {
  vi.restoreAllMocks();
});

const dirs = (container: HTMLElement, selector: string) =>
  [...container.querySelectorAll(selector)].map((el) => el.getAttribute('dir'));
const effectiveDir = (el: Element) => el.closest('[dir]')?.getAttribute('dir') ?? null;

describe('Markdown · direction (A1)', () => {
  it('ar-basic: every paragraph and item is RTL, including the one starting with "React"', () => {
    const { container } = render(<Markdown strings={ar}>{fixtures['ar-basic'].reply}</Markdown>);
    const paragraphs = [...container.querySelectorAll('p')];
    expect(paragraphs.find((p) => p.textContent?.startsWith('React'))?.getAttribute('dir')).toBe('rtl');
    expect(dirs(container, 'p')).toEqual(paragraphs.map(() => 'rtl'));
    expect(dirs(container, 'li')).toEqual(['rtl', 'rtl', 'rtl']);
    expect(container.querySelector('code')?.getAttribute('dir')).toBe('ltr');
  });

  it('en-basic: everything is LTR, including the sentence with an Arabic phrase', () => {
    const { container } = render(<Markdown strings={en}>{fixtures['en-basic'].reply}</Markdown>);
    expect([...container.querySelectorAll('p')].at(-1)?.textContent).toContain('دالة التنظيف');
    expect(new Set(dirs(container, 'p, li'))).toEqual(new Set(['ltr']));
  });

  it('ar-code: prose is RTL and the code block is LTR', () => {
    const { container } = render(<Markdown strings={ar}>{fixtures['ar-code'].reply}</Markdown>);
    expect(new Set(dirs(container, 'p'))).toEqual(new Set(['rtl']));
    const block = container.querySelector('[data-streamdown="code-block"]');
    expect(block).not.toBeNull();
    expect(effectiveDir(block!)).toBe('ltr');
  });

  it('gives each item of a mixed list its own direction while streaming', () => {
    const list = [
      '- التثبيت عبر pnpm',
      '- Configure `components.json` with rtl enabled',
      '- اختبر المكوّن في Strict Mode',
      '  - nested English item',
      '  - عنصر متداخل بالعربية',
    ].join('\n');
    const { container } = render(
      <Markdown strings={ar} streaming>
        {list}
      </Markdown>,
    );
    expect(dirs(container, 'li')).toEqual(['rtl', 'ltr', 'rtl', 'ltr', 'rtl']);
  });
});

describe('Markdown · tables (A2)', () => {
  it('gives the table one direction, its cells none, and isolates cell text that runs the other way', () => {
    const table = [
      '| مصفوفة الاعتماديات | متى يعمل التنظيف؟ |',
      '|---|---|',
      '| بدون مصفوفة | بعد كل عرض |',
      '| `[userId]` | When userId changes, and on unmount. |',
    ].join('\n');
    const { container } = render(<Markdown strings={ar}>{table}</Markdown>);
    const el = container.querySelector('table');
    expect(el).not.toBeNull();
    expect(effectiveDir(el!)).toBe('rtl');
    expect(dirs(container, 'th, td').every((dir) => dir === null)).toBe(true);
    expect(container.querySelectorAll('td').length).toBe(4);
    const english = [...container.querySelectorAll('td')].find((td) => td.textContent?.startsWith('When'));
    expect(english?.querySelector(':scope > span[dir="ltr"]')?.textContent).toBe('When userId changes, and on unmount.');
    expect(container.querySelectorAll('td > span[dir], th > span[dir]')).toHaveLength(1);
  });

  it('keeps GFM column alignment', () => {
    const { container } = render(<Markdown strings={en}>{'| a | b |\n|:---:|---|\n| 1 | 2 |'}</Markdown>);
    const [centered, plain] = [...container.querySelectorAll('td')] as HTMLElement[];
    expect(centered?.style.textAlign).toBe('center');
    expect(plain?.style.textAlign).toBe('');
  });

  it('shows no table toolbar (matches the approved design)', () => {
    const { container } = render(<Markdown strings={en}>{'| a | b |\n|---|---|\n| 1 | 2 |'}</Markdown>);
    expect(container.querySelector('table')).not.toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

describe('Markdown · images and unsafe output (A4)', () => {
  it('replaces images with a placeholder and never renders <img>', () => {
    const { container } = render(<Markdown strings={ar}>{'صورة ![tracker](https://example.com/pixel.png) هنا'}</Markdown>);
    expect(container.querySelector('img')).toBeNull();
    const placeholder = container.querySelector('[data-hiwar="image-blocked"]');
    expect(placeholder?.textContent).toContain(ar.imageBlocked);
    expect(placeholder?.textContent).toContain('tracker');
    expect(container.innerHTML).not.toContain('example.com/pixel.png');
  });

  it('blocks javascript: links and strips scripts and event handlers', () => {
    const md = '[رابط خطير](javascript:alert(1)) <script>alert(1)</script> <img src="x" onerror="alert(1)"> <b>bold html</b>';
    const { container } = render(<Markdown strings={ar}>{md}</Markdown>);
    expect(container.innerHTML).not.toMatch(/javascript:/i);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')?.textContent).toBe('bold html');
  });
});

describe('Markdown · external links (A5)', () => {
  const link = (strings: typeof en) =>
    render(<Markdown strings={strings}>{'Read [the lesson](https://learn2ux.com/lessons/4).'}</Markdown>);

  it.each([
    ['English', en],
    ['Arabic', ar],
  ] as const)('asks before opening, in a real dialog (%s)', async (_name, strings) => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    link(strings);
    fireEvent.click(screen.getByRole('button', { name: 'the lesson' }));

    const dialog = await screen.findByRole('dialog', { name: strings.openExternalLink });
    expect(within(dialog).getByText(strings.externalLinkWarning)).toBeInTheDocument();
    expect(within(dialog).getByText('https://learn2ux.com/lessons/4')).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: strings.openLink }));
    expect(open).toHaveBeenCalledWith('https://learn2ux.com/lessons/4', '_blank', 'noreferrer');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes on Cancel without opening anything', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    link(ar);
    fireEvent.click(screen.getByRole('button', { name: 'the lesson' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: ar.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(open).not.toHaveBeenCalled();
  });

  it('moves focus into the dialog and gives it back to the link on Escape', async () => {
    vi.spyOn(window, 'open').mockImplementation(() => null);
    link(en);
    const button = screen.getByRole('button', { name: 'the lesson' });
    button.focus(); // as a keyboard user (or a click in Chromium) would
    fireEvent.click(button);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  });

  it('copies the link and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    link(en);
    fireEvent.click(screen.getByRole('button', { name: 'the lesson' }));
    const dialog = await screen.findByRole('dialog');
    await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: en.copyLink })));
    expect(writeText).toHaveBeenCalledWith('https://learn2ux.com/lessons/4');
    expect(within(dialog).getByRole('button', { name: en.copied })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('opens trusted hosts directly, without the dialog', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <Markdown strings={en} trustedLinkHosts={['learn2ux.com']}>
        {'[lesson](https://www.learn2ux.com/lessons/4)'}
      </Markdown>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'lesson' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://www.learn2ux.com/lessons/4', '_blank', 'noreferrer'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Markdown · strings', () => {
  it('labels the code copy button from core strings, with Hiwar’s icon, and shows no download button', () => {
    render(<Markdown strings={ar}>{fixtures['ar-code'].reply}</Markdown>);
    const copy = screen.getByRole('button', { name: ar.copyCode });
    // Visible label, as in the Figma CodeBlock; the name ("نسخ الكود") contains it.
    expect(copy).toHaveTextContent(ar.copy);
    expect(copy.querySelector('svg.lucide-copy')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /download/i })).toBeNull();
  });

  it('switches language when the strings change', () => {
    const md = '![tracker](https://example.com/pixel.png)';
    const { container, rerender } = render(<Markdown strings={ar}>{md}</Markdown>);
    expect(container.textContent).toContain(ar.imageBlocked);
    rerender(<Markdown strings={en}>{md}</Markdown>);
    expect(container.textContent).toContain(en.imageBlocked);
    expect(container.textContent).not.toContain(ar.imageBlocked);
  });
});

describe('Markdown · code blocks (T2.1)', () => {
  const reply = fixtures['ar-code'].reply;
  const codeOf = (markdown: string) => /```\w*\n([\s\S]*?)\n```/.exec(markdown)![1]!;
  const tokens = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-streamdown="code-block-body"] code > span > span')];
  const colourOf = (container: HTMLElement, text: string) =>
    tokens(container)
      .find((token) => token.textContent?.includes(text))
      ?.style.getPropertyValue('--sdm-c');

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('copies the code, then shows and announces "copied"', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<Markdown strings={ar}>{reply}</Markdown>);
    const copy = screen.getByRole('button', { name: ar.copyCode });

    fireEvent.click(copy);
    // The code as Streamdown renders it: with a final newline.
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${codeOf(reply)}\n`));
    expect(copy).toHaveTextContent(ar.copied);
    expect(copy.querySelector('svg.lucide-check')).not.toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(ar.copied);
  });

  it('highlights code in Hiwar’s colours once Shiki loads: comments in secondary text, the rest in code text', async () => {
    const { container } = render(<Markdown strings={ar}>{reply}</Markdown>);
    // Shiki loads on demand and highlights asynchronously.
    await waitFor(() => expect(colourOf(container, '//')).toBe('var(--muted-foreground)'), { timeout: 15_000 });
    expect(colourOf(container, 'setInterval')).toBe('var(--code-foreground)');
    expect(tokens(container).find((token) => token.textContent?.includes('//'))?.textContent).toMatch(/^\/\/ /);
  });

  it('numbers the lines', () => {
    const { container } = render(<Markdown strings={ar}>{reply}</Markdown>);
    const lines = [...container.querySelectorAll('[data-streamdown="code-block-body"] code > span')];
    expect(lines).toHaveLength(codeOf(reply).split('\n').length);
    for (const line of lines) expect(line.className).toContain('counter(line)');
  });
});

describe('Markdown · partial markdown while streaming', () => {
  const source =
    '## مثال\n\nهذا **نص عريض** ورابط [الدرس](https://learn2ux.com/lessons/4).\n\n| الحالة | النتيجة |\n|---|---|\n| `[]` | عند الإزالة |\n\n```ts\nconst id = setInterval(tick, 1000);\n```\n';
  const cutAfter = (marker: string) => source.slice(0, source.indexOf(marker) + marker.length);

  it.each([
    ['inside **bold**', '**نص ع', 'نص ع'],
    ['inside a link URL', '](https://learn2u', 'الدرس'],
    ['halfway through a table row', '| `[]` | عند', 'عند'],
    ['inside an open code fence', 'setInterval(ti', 'setInterval(ti'],
  ])('shows no raw markdown when cut %s', (_case, marker, shown) => {
    const { container } = render(
      <Markdown strings={ar} streaming>
        {cutAfter(marker)}
      </Markdown>,
    );
    const visible = container.textContent ?? '';
    expect(visible).toContain(shown);
    expect(visible).not.toContain('**');
    expect(visible).not.toContain('](');
    expect(visible).not.toContain('```');
  });

  it('keeps the unfinished code inside a code block', () => {
    const { container } = render(
      <Markdown strings={ar} streaming>
        {cutAfter('setInterval(ti')}
      </Markdown>,
    );
    expect(container.querySelector('[data-streamdown="code-block"]')?.textContent).toContain('setInterval(ti');
  });

  it.each([
    ['the mid-stream sample', source],
    ['ar-basic', fixtures['ar-basic'].reply],
    ['en-basic', fixtures['en-basic'].reply],
    ['ar-code', fixtures['ar-code'].reply],
  ])('never shows raw markdown while %s streams in, one character at a time', (_name, text) => {
    const { container, rerender } = render(
      <Markdown strings={ar} streaming>
        {''}
      </Markdown>,
    );
    const leaks: string[] = [];
    for (let end = 1; end <= text.length; end++) {
      rerender(
        <Markdown strings={ar} streaming>
          {text.slice(0, end)}
        </Markdown>,
      );
      // Prose only: code shows its content as typed, by design.
      const prose = container.cloneNode(true) as HTMLElement;
      for (const code of prose.querySelectorAll('code, pre')) code.remove();
      const visible = prose.textContent ?? '';
      for (const syntax of [/\*\*/, /\]\(/, /```/, /\|/, /\[/, /#/]) {
        if (syntax.test(visible)) leaks.push(`…${JSON.stringify(text.slice(Math.max(0, end - 14), end))} shows ${syntax}`);
      }
    }
    expect(leaks).toEqual([]);
  });
});

describe('isTrustedLink', () => {
  const origin = 'https://hiwar.example';
  it.each([
    ['same origin', '/lessons/4', true],
    ['trusted host', 'https://learn2ux.com/x', true],
    ['trusted subdomain', 'https://www.learn2ux.com/x', true],
    ['look-alike host', 'https://evil-learn2ux.com/x', false],
    ['trusted name as a subdomain of another host', 'https://learn2ux.com.evil.example/x', false],
    ['other host', 'https://example.com', false],
    ['javascript: URL', 'javascript:alert(1)', false],
    ['mailto: URL', 'mailto:hi@learn2ux.com', false],
    ['not a URL', 'http://', false],
  ] as const)('%s → %s', (_case, url, expected) => {
    expect(isTrustedLink(url, ['learn2ux.com'], origin)).toBe(expected);
  });
});
