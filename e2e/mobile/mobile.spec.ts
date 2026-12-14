import { expect, type Page, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import type { Locale } from '../../registry/hiwar/core/types';

/**
 * T4.3: the demo on a phone (the `mobile` project: 375 x 812, touch). What a desktop browser can't
 * show: Enter adds a line on a touch screen, the message box stays at the bottom of the visible
 * page, nothing scrolls sideways, and the scenario picker has room at 320 px.
 *
 * Not covered, because Chromium's emulation can't: a real on-screen keyboard (a short viewport
 * stands in for it) and real safe-area insets (`env()` is 0 here; the page opts in through
 * `viewport-fit=cover`, which is checked).
 */
const REPLY_TIMEOUT = { timeout: 15_000 };

function demo(page: Page, locale: Locale) {
  const strings = createStrings(locale);
  return {
    strings,
    box: page.getByRole('textbox', { name: strings.composerPlaceholder }),
    send: page.getByRole('button', { name: strings.send, exact: true }),
    composer: page.locator('[data-hiwar="composer"]'),
    thread: page.locator('[data-hiwar="thread"]'),
    questions: page.locator('[data-hiwar="message"][data-role="user"]'),
    replies: page.locator('[data-hiwar="message"][data-role="assistant"]'),
    picker: page.getByRole('combobox'),
    header: page.locator('header'),
  };
}

for (const locale of ['ar', 'en'] as const) {
  test.describe(`/${locale} on a phone`, () => {
    test('the project is a touch phone: a coarse pointer, 375 px wide', async ({ page }) => {
      await page.goto(`/${locale}/demo`);
      const facts = await page.evaluate(() => ({
        coarse: matchMedia('(pointer: coarse)').matches,
        width: innerWidth,
      }));
      expect(facts).toEqual({ coarse: true, width: 375 });
    });

    test('Enter adds a line and only Send sends; the key is labelled Enter, not Send', async ({ page }) => {
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);
      await expect(d.box).toHaveAttribute('enterkeyhint', 'enter');
      // No "Enter to send" help: it isn't true here.
      await expect(page.getByText(d.strings.enterToSend)).toHaveCount(0);

      await d.box.fill('');
      await d.box.press('a');
      await d.box.press('Enter');
      await d.box.press('b');
      await expect(d.box).toHaveValue('a\nb');
      await expect(d.questions).toHaveCount(0);

      await d.send.tap();
      await expect(d.questions).toHaveCount(1);
      await expect(d.box).toHaveValue('');
      await expect(d.replies).toHaveCount(1, REPLY_TIMEOUT);
    });

    test('Ctrl+Enter still sends, for a keyboard on a tablet', async ({ page }) => {
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);
      await d.box.fill('hello');
      await d.box.press('Control+Enter');
      await expect(d.questions).toHaveCount(1);
    });

    test('the page opts in to safe areas and to a keyboard that resizes it', async ({ page }) => {
      await page.goto(`/${locale}/demo`);
      const content = await page.locator('meta[name="viewport"]').getAttribute('content');
      expect(content).toContain('viewport-fit=cover');
      expect(content).toContain('interactive-widget=resizes-content');
    });

    test('the page itself never scrolls, and the box stays at the bottom after a conversation', async ({ page }) => {
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);
      const before = await d.composer.boundingBox();
      for (let turn = 0; turn < 3; turn++) {
        await d.box.fill(`message ${turn}`);
        await d.send.tap();
        await expect(d.replies).toHaveCount(turn + 1, REPLY_TIMEOUT);
        await expect(d.send).toBeVisible(REPLY_TIMEOUT);
      }
      const after = await d.composer.boundingBox();
      const page_ = await page.evaluate(() => ({
        scrollY,
        overflow: document.documentElement.scrollHeight - innerHeight,
        height: innerHeight,
      }));
      expect(page_.scrollY).toBe(0);
      expect(page_.overflow).toBeLessThanOrEqual(0);
      // Same place before and after, and 12 px (0.75rem) from the bottom edge.
      expect(after!.y + after!.height).toBeCloseTo(before!.y + before!.height, 0);
      expect(after!.y + after!.height).toBeCloseTo(page_.height - 12, 0);
      // The thread is the part that scrolled.
      const thread = await d.thread.locator('[tabindex]').first().evaluate((el) => el.scrollHeight > el.clientHeight);
      expect(thread).toBe(true);
    });

    test('with a short viewport (a keyboard open) the box is still whole and on screen', async ({ page }) => {
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);
      await page.setViewportSize({ width: 375, height: 380 });
      const box = await d.composer.boundingBox();
      expect(box!.y).toBeGreaterThan(0);
      expect(box!.y + box!.height).toBeCloseTo(380 - 12, 0);
      await expect(d.send).toBeInViewport();
      await expect(d.thread).toBeVisible();
    });

    for (const width of [375, 320]) {
      test(`nothing scrolls sideways at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 812 });
        await page.goto(`/${locale}/demo`);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(wide).toBeLessThanOrEqual(0);
      });
    }

    test('at 320 px the scenario picker has a row of its own and shows every title whole', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);

      const title = await page.getByRole('heading', { level: 1 }).boundingBox();
      const picker = await d.picker.boundingBox();
      expect(picker!.y).toBeGreaterThan(title!.y + title!.height);
      // 320 minus the header's 16 px padding on each side.
      expect(picker!.width).toBeCloseTo(288, 0);

      const titles = await d.picker.locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
      expect(titles.length).toBeGreaterThan(5);
      for (const value of titles) {
        await d.picker.selectOption(value);
        const clipped = await d.picker.evaluate((el) => el.scrollWidth > el.clientWidth);
        expect(clipped, `title of ${value} is cut`).toBe(false);
      }
    });

    test('at 375 px the header stays one row', async ({ page }) => {
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);
      const header = await d.header.boundingBox();
      // 16 + 24 (the title's line) + 16 plus the border: one row, not two.
      expect(header!.height).toBeLessThan(80);
    });
  });
}
