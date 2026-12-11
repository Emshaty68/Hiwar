import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HiwarSourcePart, Locale, NumberingSystem } from '../core/types';
import { CitationMarker, CitationPreview, CLOSE_DELAY_MS, displayUrl, OPEN_DELAY_MS, safeHref, SourceList } from './citation';
import { HiwarProvider } from './hiwar-provider';

const react: HiwarSourcePart = {
  type: 'source',
  index: 1,
  id: 'src-1',
  title: 'useEffect – React',
  url: 'https://react.dev/reference/react/useEffect',
};
const lesson: HiwarSourcePart = {
  type: 'source',
  index: 2,
  id: 'src-2',
  title: 'الدرس 4: التأثيرات الجانبية',
  url: 'https://www.example.com/lessons/4#2',
  snippet: 'أبقِ المستخدم على علم بما يحدث',
  locator: '§2',
};

const renderIn = (locale: Locale, ui: ReactElement, numberingSystem?: NumberingSystem) =>
  render(
    <HiwarProvider locale={locale} numberingSystem={numberingSystem}>
      {ui}
    </HiwarProvider>,
  );

/** A marker between two other focusable elements, as in a reply. */
const inText = (source: HiwarSourcePart = react) => (
  <p>
    <button type="button">قبل</button> تعمل دالة التنظيف قبل كل تشغيل <CitationMarker source={source} /> للتأثير{' '}
    <button type="button">بعد</button>
  </p>
);

/**
 * jsdom has no layout: every box, the viewport's too, is 0×0 at the origin. floating-ui would find
 * the marker clipped, and `hideWhenDetached` would hide the preview. Give the viewport its size and
 * the markers theirs, at `markerTop`: in view unless a test moves them.
 */
let markerTop = 100;
function stubLayout() {
  const html = document.documentElement;
  Object.defineProperty(html, 'clientWidth', { configurable: true, value: 1024 });
  Object.defineProperty(html, 'clientHeight', { configurable: true, value: 768 });
  const box = (left: number, y: number, width: number, height: number) =>
    ({ x: left, y, left, top: y, width, height, right: left + width, bottom: y + height, toJSON: () => ({}) }) as DOMRect;
  const spy = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      return this.dataset.hiwar === 'citation' ? box(100, markerTop, 23, 18) : box(0, 0, 0, 0);
    });
  return () => {
    spy.mockRestore();
    Reflect.deleteProperty(html, 'clientWidth');
    Reflect.deleteProperty(html, 'clientHeight');
  };
}

beforeEach(() => {
  markerTop = 100;
  return stubLayout();
});

const sleep = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
const marker = (name = 'المصدر 1') => screen.getByRole('button', { name });
const preview = () => screen.queryByRole('dialog');

describe('CitationMarker', () => {
  it.each([
    ['ar', undefined, '1', 'المصدر 1'],
    ['ar', 'arab', '١', 'المصدر ١'],
    ['en', undefined, '1', 'Source 1'],
  ] as const)('%s, digits %s: shows %s in a button named "%s"', (locale, digits, shown, name) => {
    renderIn(locale, <CitationMarker source={react} />, digits);
    const button = screen.getByRole('button', { name });
    expect(button).toHaveTextContent(shown);
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens its preview on focus without moving focus, and Escape closes it', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText());
    await user.tab();
    await user.tab();
    expect(marker()).toHaveFocus();
    expect(screen.getByRole('dialog', { name: react.title })).toBeInTheDocument();
    expect(marker()).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(preview()).toBeNull();
    expect(marker()).toHaveFocus();
    expect(marker()).toHaveAttribute('aria-expanded', 'false');

    // Focus that leaves and comes back opens it again.
    await user.tab({ shift: true });
    await user.tab();
    expect(preview()).not.toBeNull();
  });

  it('Enter moves focus into the preview, and Escape gives it back to the marker', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText());
    act(() => marker().focus());
    await user.keyboard('{Enter}');
    const link = within(screen.getByRole('dialog')).getByRole('link', { name: 'افتح المصدر' });
    expect(link).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(preview()).toBeNull();
    expect(marker()).toHaveFocus();

    // Enter right after Escape opens it again, though the marker kept focus throughout.
    await user.keyboard('{Enter}');
    expect(within(screen.getByRole('dialog')).getByRole('link')).toHaveFocus();
  });

  it('Tab order runs as if the preview sat right after the marker', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText());
    act(() => marker().focus());
    await user.keyboard('{Enter}');

    await user.tab({ shift: true });
    expect(marker()).toHaveFocus();
    expect(preview()).not.toBeNull();

    await user.keyboard('{Enter}');
    await user.tab();
    expect(screen.getByRole('button', { name: 'بعد' })).toHaveFocus();
    expect(preview()).toBeNull();
  });

  // These two use fireEvent, not user-event: fireEvent dispatches at once, so no timer can run
  // between an event and the check after it, however busy the machine. user-event awaits
  // between steps, and on a loaded machine the 150 ms delay could pass inside one.
  const mouse = { pointerType: 'mouse' };
  const pointerOnto = (to: Element, from?: Element) => {
    if (from) fireEvent.pointerOut(from, { ...mouse, relatedTarget: to });
    fireEvent.pointerOver(to, { ...mouse, relatedTarget: from ?? null });
  };
  const pointerOff = (from: Element) => fireEvent.pointerOut(from, { ...mouse, relatedTarget: document.body });

  it('opens on hover after a delay, stays open while the pointer moves onto it, and closes after it leaves', async () => {
    renderIn('ar', inText());
    pointerOnto(marker());
    expect(preview()).toBeNull();
    const dialog = await screen.findByRole('dialog', { name: react.title });

    pointerOnto(dialog, marker());
    await sleep(CLOSE_DELAY_MS * 2);
    expect(preview()).not.toBeNull();

    pointerOff(dialog);
    expect(preview()).not.toBeNull();
    await waitFor(() => expect(preview()).toBeNull());
    expect(marker()).not.toHaveFocus();
  });

  it(`opens ${OPEN_DELAY_MS} ms after the pointer comes to rest, and closes ${CLOSE_DELAY_MS} ms after it leaves`, async () => {
    vi.useFakeTimers();
    try {
      const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
      renderIn('ar', inText());
      pointerOnto(marker());
      await wait(OPEN_DELAY_MS - 1);
      expect(preview()).toBeNull();
      await wait(1);
      expect(preview()).not.toBeNull();

      pointerOff(marker());
      await wait(CLOSE_DELAY_MS - 1);
      expect(preview()).not.toBeNull();
      await wait(1);
      expect(preview()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('passing over a marker never opens it, not even for a moment', async () => {
    renderIn('ar', inText());
    const expanded: (string | null)[] = [];
    const observer = new MutationObserver(() => expanded.push(marker().getAttribute('aria-expanded')));
    observer.observe(marker(), { attributes: true, attributeFilter: ['aria-expanded'] });

    pointerOnto(marker());
    pointerOff(marker());
    await sleep(OPEN_DELAY_MS + CLOSE_DELAY_MS + 50);
    observer.disconnect();
    expect(expanded).toEqual([]);
    expect(preview()).toBeNull();
  });

  it('Escape closes a hovered preview, which stays closed until the pointer comes back', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText());
    await user.hover(marker());
    await screen.findByRole('dialog');

    await user.keyboard('{Escape}');
    expect(preview()).toBeNull();
    await sleep(OPEN_DELAY_MS + 50);
    expect(preview()).toBeNull();

    await user.unhover(marker());
    await user.hover(marker());
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('a click opens it with focus inside, so it stays open when the pointer leaves; a press outside closes it', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText());
    await user.click(marker());
    expect(within(screen.getByRole('dialog')).getByRole('link')).toHaveFocus();

    await user.unhover(marker());
    await sleep(CLOSE_DELAY_MS + 50);
    expect(preview()).not.toBeNull();

    await user.click(screen.getByText(/تعمل دالة التنظيف/));
    expect(preview()).toBeNull();

    // Focus left with the press: hovered again, it opens, and closes once the pointer leaves.
    await user.hover(marker());
    await screen.findByRole('dialog');
    await user.unhover(marker());
    await waitFor(() => expect(preview()).toBeNull());
  });

  // The next two pin what a dismissal does to focus: it's forgotten, and only a new focus opens
  // the preview again. Each runs a path where no blur comes to clear it.
  it('after Escape the marker keeps focus but no longer holds the preview open', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText());
    await user.tab();
    await user.tab();
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    expect(preview()).toBeNull();

    pointerOnto(marker());
    await screen.findByRole('dialog');
    pointerOff(marker());
    await waitFor(() => expect(preview()).toBeNull());
    expect(marker()).toHaveFocus();
  });

  it('a press outside that leaves focus in the preview closes it and forgets that focus', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText());
    await user.click(marker());
    expect(within(screen.getByRole('dialog')).getByRole('link')).toHaveFocus();

    // A press whose mousedown is prevented doesn't move focus. Radix closes on the click, so the
    // link is removed while it has focus, and removing an element fires no blur.
    fireEvent.pointerDown(document.body, mouse);
    fireEvent.click(document.body);
    expect(preview()).toBeNull();

    pointerOnto(marker());
    await screen.findByRole('dialog');
    pointerOff(marker());
    await waitFor(() => expect(preview()).toBeNull());
  });

  it('a touch has no hover: a tap opens it with focus on its link', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText());
    await user.pointer({ keys: '[TouchA>]', target: marker() });
    await sleep(OPEN_DELAY_MS + 50);
    expect(preview()).toBeNull();

    await user.pointer({ keys: '[/TouchA]', target: marker() });
    expect(within(screen.getByRole('dialog')).getByRole('link')).toHaveFocus();
  });

  it('without a web address, pressing it keeps focus on the marker', async () => {
    const user = userEvent.setup();
    renderIn('ar', inText({ ...react, url: undefined }));
    await user.click(marker());
    expect(screen.getByRole('dialog', { name: react.title })).toBeInTheDocument();
    expect(marker()).toHaveFocus();
  });

  it('hides the preview while its marker is scrolled out of view', async () => {
    markerTop = -200;
    renderIn('ar', inText());
    act(() => marker().focus());
    expect(screen.getByRole('dialog', { hidden: true })).toBeInTheDocument();
    await waitFor(() => expect(preview()).toBeNull());
  });

  it('puts the preview in the kit’s language and direction, not the page’s', async () => {
    const user = userEvent.setup();
    renderIn('ar', <div dir="ltr">{inText()}</div>);
    await user.click(marker());
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('dir', 'rtl');
    expect(dialog).toHaveAttribute('lang', 'ar');
  });
});

describe('CitationPreview', () => {
  it('shows the title with its locator, the passage in Arabic quotes, and the link with its address', () => {
    renderIn('ar', <CitationPreview source={lesson} />);
    expect(screen.getByText(lesson.title)).toBeInTheDocument();
    expect(screen.getByText(lesson.title).parentElement).toHaveTextContent(`${lesson.title} · §2`);
    const passage = screen.getByText(`«${lesson.snippet}»`);
    expect(passage).toHaveAttribute('dir', 'rtl');

    const link = screen.getByRole('link', { name: 'افتح المصدر' });
    expect(link).toHaveAttribute('href', lesson.url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const address = screen.getByText('example.com/lessons/4#2');
    expect(address).toHaveAttribute('dir', 'ltr');
  });

  it('quotes an English passage with English quotes, LTR, in an Arabic UI', () => {
    renderIn('ar', <CitationPreview source={{ ...react, snippet: 'The cleanup runs before the effect re-runs.' }} />);
    expect(screen.getByText('“The cleanup runs before the effect re-runs.”')).toHaveAttribute('dir', 'ltr');
  });

  it.each([
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,<script>alert(1)</script>'],
    ['a relative address', '/lessons/4'],
  ])('never links to %s', (_case, url) => {
    renderIn('en', <CitationPreview source={{ ...react, url }} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(react.title)).toBeInTheDocument();
  });
});

describe('SourceList', () => {
  it.each([
    ['ar', 'مصدران'],
    ['en', '2 sources'],
  ] as const)('%s: a "%s" chip shows and hides the list of sources', async (locale, chip) => {
    const user = userEvent.setup();
    renderIn(locale, <SourceList sources={[react, lesson]} />);
    const toggle = screen.getByRole('button', { name: chip });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list')).toBeNull();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByRole('list');
    expect(toggle).toHaveAttribute('aria-controls', list.id);
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      '1useEffect – React · react.dev',
      `2${lesson.title} · example.com`,
    ]);
    const links = within(list).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href'), link.getAttribute('target')])).toEqual([
      [react.title, react.url, '_blank'],
      [lesson.title, lesson.url, '_blank'],
    ]);

    await user.click(toggle);
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('lists a source without a web address as text', async () => {
    const user = userEvent.setup();
    renderIn('en', <SourceList sources={[{ type: 'source', index: 1, id: 'doc', title: 'Handbook.pdf' }]} />);
    await user.click(screen.getByRole('button', { name: '1 source' }));
    expect(screen.getByRole('listitem')).toHaveTextContent('1Handbook.pdf');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('renders nothing without sources', () => {
    const { container } = renderIn('ar', <SourceList sources={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('safeHref and displayUrl', () => {
  it.each([
    ['https', 'https://react.dev/learn', 'https://react.dev/learn'],
    ['http', 'http://example.com', 'http://example.com/'],
    ['javascript:', 'javascript:alert(1)', undefined],
    ['mailto:', 'mailto:a@example.com', undefined],
    ['relative', '/x', undefined],
    ['not a URL', 'نص', undefined],
    ['missing', undefined, undefined],
  ])('safeHref · %s', (_case, url, expected) => {
    expect(safeHref(url)).toBe(expected);
  });

  it.each([
    ['https://www.example.com/lessons/4#2', 'example.com/lessons/4#2'],
    ['https://react.dev/', 'react.dev'],
    ['https://react.dev/learn/?utm_source=x', 'react.dev/learn'],
    ['https://ar.wikipedia.org/wiki/%D8%AD%D9%88%D8%A7%D8%B1', 'ar.wikipedia.org/wiki/حوار'],
    ['https://example.com/%E0%A4%A', 'example.com/%E0%A4%A'],
  ])('displayUrl · %s → %s', (href, expected) => {
    expect(displayUrl(href)).toBe(expected);
  });
});
