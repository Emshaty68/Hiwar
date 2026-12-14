import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import { scrollUpByWheel } from '../scroll';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T1.5: Thread and Message in a real browser, for what jsdom can't do (AUDIT R9): scrolling,
 * "Jump to latest", and axe on the rendered states. Unit tests cover the states and the live
 * region text (registry/hiwar/ui/{message,thread}.test.tsx); T1.7 repeats the scrolling
 * checks in the demo app with a real stream and the Stop button.
 */
const pages: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];
const allCombos: Combo[] = [...pages, ...pages.map((c) => ({ ...c, theme: 'dark' as const }))];

async function openStory(page: Page, id: string, c: Combo) {
  await page.goto(storyUrl(id, c));
  // Storybook's first load is heavy; same 15 s allowance as the other Storybook specs.
  await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
}

const distanceFromBottom = (scroller: Locator) =>
  scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);

/**
 * Closer than this to the end, the thread is at the newest message. use-stick-to-bottom rests
 * 1 px above the end on purpose, and Chrome's scroll anchoring can add 1 px: when content above
 * the view shrinks by a fraction of a pixel, the anchor's shift and scrollHeight can round
 * different ways, and the library only follows content that grows. Seen on Linux CI as the web
 * fonts and the highlighted code arrived after the first render (T2.1).
 */
const AT_BOTTOM_PX = 3;

/**
 * The alpha (0–1) of an element's background once its transitions end, read through a canvas
 * so any colour format works. A colour the canvas can't read gives 0, so the check fails.
 */
const settledBackgroundAlpha = (locator: Locator) =>
  locator.evaluate(async (el) => {
    void getComputedStyle(el).backgroundColor; // starts a pending transition, e.g. after hover
    await Promise.all(el.getAnimations().map((animation) => animation.finished));
    const context = document.createElement('canvas').getContext('2d')!;
    context.fillStyle = 'rgba(0, 0, 0, 0)';
    context.fillStyle = getComputedStyle(el).backgroundColor;
    context.fillRect(0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data[3]! / 255;
  });

for (const c of pages) {
  const strings = createStrings(c.locale);

  test.describe(`Hiwar/Thread · ${c.locale} · ${c.dir}`, () => {
    test('opens at the newest message; after scrolling up, "Jump to latest" goes back down and keeps focus in the conversation', async ({
      page,
    }) => {
      await openStory(page, 'hiwar-thread--conversation', c);
      const scroller = page.getByRole('region', { name: strings.conversation });
      const jump = page.getByRole('button', { name: strings.jumpToLatest });
      await expect.poll(() => distanceFromBottom(scroller)).toBeLessThan(AT_BOTTOM_PX);
      await expect(jump).toBeHidden();

      await scrollUpByWheel(page, scroller, 600);
      await expect(jump).toBeVisible();
      expect(await distanceFromBottom(scroller)).toBeGreaterThan(100);

      await jump.click();
      await expect.poll(() => distanceFromBottom(scroller)).toBeLessThan(AT_BOTTOM_PX);
      await expect(jump).toBeHidden();
      await expect(scroller).toBeFocused();
    });

    test('stays at the newest text while a reply streams, then announces it once', async ({ page }) => {
      await openStory(page, 'hiwar-thread--streaming', c);
      const scroller = page.getByRole('region', { name: strings.conversation });
      const live = page.locator('[data-hiwar="message"]').last();
      const announcer = page.locator('[data-hiwar="announcer"]');

      await expect(live).toHaveAttribute('data-status', 'streaming');
      await expect(announcer).toHaveText('');
      await expect(live).toHaveAttribute('data-status', 'complete', { timeout: 15_000 });
      await expect.poll(() => distanceFromBottom(scroller)).toBeLessThan(AT_BOTTOM_PX);
      await expect(page.getByRole('button', { name: strings.jumpToLatest })).toBeHidden();
      await expect(announcer).toHaveText(`${strings.replyFinished}: دالة التنظيف هي الدالة التي تُرجعها من useEffect.`);
    });

    test('keeps following when content above the view changes height', async ({ page }) => {
      await openStory(page, 'hiwar-thread--conversation', c);
      const scroller = page.getByRole('region', { name: strings.conversation });
      const spacer = (where: 'prepend' | 'append') =>
        scroller.evaluate((el, method) => {
          const div = document.createElement('div');
          div.dataset.spacer = method;
          div.style.cssText = 'height: 200px; flex-shrink: 0';
          el.firstElementChild![method](div);
        }, where);
      await spacer('prepend');
      await expect.poll(() => distanceFromBottom(scroller)).toBeLessThan(AT_BOTTOM_PX);

      // Both in one frame: the total height stays the same, so only the browser's scroll anchoring
      // could move the view. It did in CI when fonts and highlighted code arrived mid-stream, and
      // the thread took that for the user scrolling up.
      await scroller.evaluate((el) => {
        const content = el.firstElementChild!;
        const div = content.querySelector<HTMLElement>('[data-spacer="prepend"]')!;
        content.append(div);
      });
      await page.waitForTimeout(500);
      expect(await distanceFromBottom(scroller)).toBeLessThan(AT_BOTTOM_PX);
      await expect(page.getByRole('button', { name: strings.jumpToLatest })).toBeHidden();
    });

    test('stops following the stream once the user scrolls up', async ({ page }) => {
      await openStory(page, 'hiwar-thread--streaming', c);
      const scroller = page.getByRole('region', { name: strings.conversation });
      const live = page.locator('[data-hiwar="message"]').last();
      const jump = page.getByRole('button', { name: strings.jumpToLatest });

      await expect(live).toHaveAttribute('data-status', 'streaming');
      await scrollUpByWheel(page, scroller, 400);
      await expect(jump).toBeVisible();

      await expect(live).toHaveAttribute('data-status', 'complete', { timeout: 15_000 });
      // The reply grew well past where the user stopped, and the thread didn't follow it.
      expect(await distanceFromBottom(scroller)).toBeGreaterThan(300);
      await expect(jump).toBeVisible();
    });
  });
}

for (const c of allCombos) {
  // axe can't judge text seen through other text, so it passed while the dark pill was 30 % opaque.
  test(`Hiwar/Thread · "Jump to latest" hides the text under it, hovered too · ${c.dir} · ${c.theme}`, async ({ page }) => {
    const strings = createStrings(c.locale);
    await openStory(page, 'hiwar-thread--conversation', c);
    await scrollUpByWheel(page, page.getByRole('region', { name: strings.conversation }), 600);
    const jump = page.getByRole('button', { name: strings.jumpToLatest });
    await expect(jump).toBeVisible();
    expect(await settledBackgroundAlpha(jump)).toBe(1);
    await jump.hover();
    expect(await settledBackgroundAlpha(jump)).toBe(1);
  });
}

const stories = ['hiwar-message--all-states', 'hiwar-message--user-long', 'hiwar-thread--conversation', 'hiwar-thread--empty'];

for (const c of allCombos) {
  test(`Hiwar/Thread and Message · axe finds no violations · ${c.dir} · ${c.theme}`, async ({ page }) => {
    test.slow(); // several stories in one test
    const strings = createStrings(c.locale);
    const addonAxe = watchAddonAxe(page);
    const violations: string[] = [];
    const check = async (label: string) => {
      const results = await new AxeBuilder({ page }).include('#storybook-root').analyze();
      for (const v of results.violations) violations.push(`${label}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    };

    for (const id of stories) {
      await openStory(page, id, c);
      await check(id);
    }
    // "Jump to latest" only shows after scrolling up: check it too.
    await openStory(page, 'hiwar-thread--conversation', c);
    await scrollUpByWheel(page, page.getByRole('region', { name: strings.conversation }), 600);
    await expect(page.getByRole('button', { name: strings.jumpToLatest })).toBeVisible();
    await check('conversation, scrolled up');

    expect(violations).toEqual([]);
    expect(addonAxe(), "Storybook's a11y addon ran its own axe alongside ours").toEqual([]);
  });
}
