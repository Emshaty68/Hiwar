import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T3.1: the ToolCallCard in a real browser, for what jsdom can't show: the Figma's sizes and where
 * each part sits in both directions, code that stays LTR in an Arabic UI, the keyboard and its
 * focus ring, long values at a phone's width, the chips' colours in both themes, and axe. Unit
 * tests cover the rest (registry/hiwar/ui/tool-call-card.test.tsx).
 *
 * The tests that measure use `expect.soft`, so one run names every part that is off from the
 * Figma, not just the first.
 */
const pages: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];
const allCombos: Combo[] = [...pages, ...pages.map((c) => ({ ...c, theme: 'dark' as const }))];

/** Each language with a reply in it: the ar-tool reply (a call that is done) or the en-tool-error one. */
const replyStory = (c: Combo) => (c.locale === 'ar' ? 'in-a-reply' : 'in-an-english-reply');

async function openStory(page: Page, id: string, c: Combo) {
  await page.goto(storyUrl(`hiwar-toolcallcard--${id}`, c));
  // Storybook's first load is heavy; same 15 s allowance as the other specs.
  await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
  // The web fonts swap in late and move text: measure after they have. Lay out first, which starts
  // the loads of the fonts in use; `document.fonts.ready` waits only for loads already started.
  await page.evaluate(async () => {
    document.body.getBoundingClientRect();
    await document.fonts.ready;
  });
}

const card = (page: Page, state?: string) =>
  page.locator(`#storybook-root [data-hiwar="tool-call"]${state ? `[data-state="${state}"]` : ''}`).first();
const headerOf = (root: Locator) => root.getByRole('button', { name: /searchLessons/ });

type Box = { x: number; y: number; width: number; height: number };
const box = async (target: Locator): Promise<Box> => (await target.boundingBox())!;
/** From the start edge of `outer` to the start edge of `inner`, in the UI's direction. */
const startGap = (inner: Box, outer: Box, dir: Combo['dir']) =>
  dir === 'rtl' ? outer.x + outer.width - (inner.x + inner.width) : inner.x - outer.x;
/** From the end edge of `outer` to the end edge of `inner`. */
const endGap = (inner: Box, outer: Box, dir: Combo['dir']) => startGap(inner, outer, dir === 'rtl' ? 'ltr' : 'rtl');
/** From the end edge of `a` to the start edge of `b`, where `b` follows `a`. */
const between = (a: Box, b: Box, dir: Combo['dir']) => (dir === 'rtl' ? a.x - (b.x + b.width) : b.x - (a.x + a.width));
const centreY = (b: Box) => b.y + b.height / 2;

for (const c of pages) {
  const strings = createStrings(c.locale);

  test.describe(`Hiwar/ToolCallCard · ${c.locale} · ${c.dir}`, () => {
    test('header: name at the start, chip and chevron at the end, in the Figma’s sizes', async ({ page }) => {
      await openStory(page, 'done-open', c);
      const root = card(page);
      const head = headerOf(root);
      const wrench = head.locator('svg.lucide-wrench');
      const name = head.getByText('searchLessons', { exact: true });
      const chip = head.getByText(strings.toolDone, { exact: true });
      const chevron = head.locator('svg.lucide-chevron-down');
      const [r, h, w, n, ch, v] = await Promise.all([box(root), box(head), box(wrench), box(name), box(chip), box(chevron)]);

      await expect.soft(root).toHaveCSS('border-radius', '14px');
      await expect.soft(root, 'the rounded corners clip what is inside').toHaveCSS('overflow', 'hidden');
      expect.soft(h.height, 'header height').toBeCloseTo(48, 0);
      // The card's 1 px border and the header's 16 px padding.
      expect.soft(startGap(w, r, c.dir), 'wrench, from the start edge').toBeCloseTo(17, 0);
      expect.soft(endGap(v, r, c.dir), 'chevron, from the end edge').toBeCloseTo(17, 0);
      expect.soft(between(w, n, c.dir), 'wrench to name').toBeCloseTo(8, 0);
      expect.soft(between(ch, v, c.dir), 'chip to chevron').toBeCloseTo(8, 0);
      expect.soft([w.width, w.height, v.width, v.height], 'icons are 16 px').toEqual([16, 16, 16, 16]);
      expect.soft(ch.height, 'chip height').toBeCloseTo(24, 0);
      await expect.soft(chip).toHaveCSS('border-radius', '20px');
      for (const part of [w, n, ch, v]) expect.soft(Math.abs(centreY(part) - centreY(h)), 'centred in the header').toBeLessThan(1);

      await expect.soft(name).toHaveCSS('font-family', /IBM Plex Mono/);
      await expect.soft(name).toHaveCSS('font-size', '13px');
      await expect.soft(name).toHaveCSS('line-height', '20px');
      await expect.soft(name).toHaveCSS('font-weight', '500');

      // The chip: 12/16 medium text, a 14 px icon, and 8 px of padding at its start.
      const icon = await box(chip.locator('svg'));
      await expect.soft(chip).toHaveCSS('font-size', '12px');
      await expect.soft(chip).toHaveCSS('line-height', '16px');
      await expect.soft(chip).toHaveCSS('font-weight', '500');
      expect.soft([icon.width, icon.height], 'the chip’s icon is 14 px').toEqual([14, 14]);
      expect.soft(startGap(icon, ch, c.dir), 'the chip’s padding, at its start').toBeCloseTo(8, 0);

      // The header is a button: a pointer over it, and a wash while the pointer is there.
      await expect.soft(head).toHaveCSS('cursor', 'pointer');
      await expect.soft(head).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await head.hover();
      await expect.soft(head).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    });

    test('body: a divider, labels and code boxes in the Figma’s sizes', async ({ page }) => {
      await openStory(page, 'done-open', c);
      const root = card(page);
      const [input, result] = await root.locator('pre').all();
      const body = input!.locator('xpath=..');
      const label = root.getByText(strings.toolInput, { exact: true });
      const [r, b, l, i] = await Promise.all([box(root), box(body), box(label), box(input!)]);

      await expect.soft(body).toHaveCSS('border-top-width', '1px');
      expect.soft(startGap(l, r, c.dir), 'label, from the start edge').toBeCloseTo(17, 0);
      expect.soft(startGap(i, b, c.dir), 'code box, from the body’s start edge').toBeCloseTo(16, 0);
      expect.soft(endGap(i, b, c.dir), 'code box, from the body’s end edge').toBeCloseTo(16, 0);
      expect.soft(i.y - (l.y + l.height), 'label to its code box').toBeCloseTo(8, 0);
      // Between the boxes: a gap (8), the "Result" label (16) and a gap (8).
      const res = await box(result!);
      expect.soft(res.y - (i.y + i.height), 'input box to result box').toBeCloseTo(32, 0);
      // The divider's 1 px and 12 px of padding above the first label; 12 px of padding under the last box.
      expect.soft(l.y - b.y, 'label, from the divider').toBeCloseTo(13, 0);
      expect.soft(b.y + b.height - (res.y + res.height), 'result box, from the body’s bottom edge').toBeCloseTo(12, 0);
      await expect.soft(label).toHaveCSS('font-size', '12px');
      await expect.soft(label).toHaveCSS('line-height', '16px');
      await expect.soft(label).toHaveCSS('font-weight', '500');
      await expect.soft(input!).toHaveCSS('font-family', /IBM Plex Mono/);
      await expect.soft(input!).toHaveCSS('font-size', '12px');
      await expect.soft(input!).toHaveCSS('line-height', '18px');
      await expect.soft(input!).toHaveCSS('border-radius', '10px');
      await expect.soft(input!).toHaveCSS('padding', '8px 12px');
    });

    test('the input and the result are LTR code in either direction; the labels follow the UI', async ({ page }) => {
      await openStory(page, 'done-open', c);
      const root = card(page);
      const code = root.locator('pre');
      await expect(code).toHaveCount(2);
      for (const pre of await code.all()) {
        await expect.soft(pre).toHaveCSS('direction', 'ltr');
        // The first line starts at the box's left edge, past its 12 px of padding, also on an RTL page.
        const left = await pre.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects()[0]!.left - el.getBoundingClientRect().left;
        });
        expect.soft(left).toBeCloseTo(12, 0);
      }
      await expect.soft(root.getByText('searchLessons', { exact: true })).toHaveCSS('direction', 'ltr');
      await expect.soft(root.getByText(strings.toolInput, { exact: true })).toHaveCSS('direction', c.dir);
      await expect.soft(root.getByText(strings.toolOutput, { exact: true })).toHaveCSS('direction', c.dir);
    });

    test('Tab reaches the header; Enter and Space open and close it, and its focus ring shows', async ({ page }) => {
      await openStory(page, 'done', c);
      const root = card(page);
      const head = headerOf(root);
      await page.keyboard.press('Tab');
      await expect(head).toBeFocused();
      // The ring is a shadow; the browser's own outline would double it.
      await expect(head).toHaveCSS('outline-style', 'none');
      await expect(head).not.toHaveCSS('box-shadow', 'none');
      await expect(head).toHaveAttribute('aria-expanded', 'false');
      await expect(root.locator('pre')).toHaveCount(0);
      // The chevron points down while it is closed and turns over when it opens (it eases there, so
      // these checks wait for it to arrive).
      const chevron = head.locator('svg.lucide-chevron-down');
      await expect(chevron).toHaveCSS('rotate', 'none');

      for (const key of ['Enter', 'Space']) {
        await page.keyboard.press(key);
        await expect(head).toHaveAttribute('aria-expanded', 'true');
        await expect(root.locator('pre')).toHaveCount(2);
        await expect(chevron).toHaveCSS('rotate', '180deg');
        await page.keyboard.press(key);
        await expect(head).toHaveAttribute('aria-expanded', 'false');
        await expect(root.locator('pre')).toHaveCount(0);
        await expect(chevron).toHaveCSS('rotate', 'none');
        await expect(head).toBeFocused();
      }
    });

    test('the spinner turns, and the card holds still for a person who asked for less motion', async ({ page }) => {
      await openStory(page, 'all-states', c);
      const running = card(page, 'running');
      const spinner = running.getByText(strings.toolRunning, { exact: true }).locator('svg');
      const chevron = headerOf(running).locator('svg.lucide-chevron-down');
      await expect.soft(spinner).toHaveCSS('animation-name', 'spin');
      await expect.soft(chevron).not.toHaveCSS('transition-property', 'none');

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.soft(spinner).toHaveCSS('animation-name', 'none');
      await expect.soft(chevron).toHaveCSS('transition-property', 'none');
    });

    test('failed: the error spans the body, and Retry under it sits at the start and hugs its text', async ({ page }) => {
      await openStory(page, 'failed', c);
      const root = card(page, 'error');
      const body = root.locator('pre').first().locator('xpath=..');
      const message = root.getByText('Search service timed out after 10 s').locator('xpath=..');
      const retry = root.getByRole('button', { name: strings.retry });
      await expect(retry).toBeVisible();
      const [b, m, t] = await Promise.all([box(body), box(message), box(retry)]);

      await expect.soft(message).toHaveCSS('font-size', '13px');
      await expect.soft(message).toHaveCSS('line-height', '20px');
      expect.soft(startGap(m, b, c.dir), 'error, from the body’s start edge').toBeCloseTo(16, 0);
      expect.soft(endGap(m, b, c.dir), 'error, from the body’s end edge').toBeCloseTo(16, 0);
      expect.soft(startGap(t, b, c.dir), 'Retry, from the body’s start edge').toBeCloseTo(16, 0);
      expect.soft(t.width, 'Retry hugs its content').toBeLessThan(b.width / 3);
      expect.soft(t.y - (m.y + m.height), 'error to Retry').toBeCloseTo(8, 0);
      await expect.soft(retry).toHaveCSS('border-radius', '10px');
      await expect.soft(retry).toHaveCSS('padding', '8px 16px');
    });
  });
}

test.describe('Hiwar/ToolCallCard · at a phone’s width', () => {
  test.use({ viewport: { width: 360, height: 740 } });
  const longName = 'searchLessonsInTheCourseCatalogByKeywordAndLevelAndLanguage';

  for (const c of pages) {
    test(`long values wrap inside the card, and a long name is cut, not pushed out · ${c.dir}`, async ({ page }) => {
      await openStory(page, 'long-values', c);
      const root = card(page);
      const r = await box(root);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      const code = await root.locator('pre').all();
      expect(code).toHaveLength(2);
      for (const pre of code) {
        // A code box wraps; it does not scroll sideways, nor spill out of the card.
        expect(await pre.evaluate((el) => el.scrollWidth <= el.clientWidth), 'a code box fits its text').toBe(true);
        const b = await box(pre);
        expect(b.x).toBeGreaterThanOrEqual(r.x);
        expect(b.x + b.width).toBeLessThanOrEqual(r.x + r.width);
      }

      const name = headerOf(root).getByText(longName, { exact: true });
      await expect.soft(name).toHaveCSS('text-overflow', 'ellipsis');
      expect.soft(await name.evaluate((el) => el.scrollWidth > el.clientWidth), 'the name is cut').toBe(true);
      const chip = headerOf(root).getByText(createStrings(c.locale).toolDone, { exact: true });
      const chevron = headerOf(root).locator('svg.lucide-chevron-down');
      const [n, ch, v] = await Promise.all([box(name), box(chip), box(chevron)]);
      expect.soft(between(n, ch, c.dir), 'the chip keeps its room').toBeGreaterThanOrEqual(8 - 0.5);
      expect.soft(endGap(v, r, c.dir), 'the chevron stays at the end').toBeCloseTo(17, 0);
    });

    test(`a long error wraps inside its box, and the box stays in the card · ${c.dir}`, async ({ page }) => {
      await openStory(page, 'long-error', c);
      const root = card(page, 'error');
      const r = await box(root);
      const text = root.getByText(/ECONNREFUSED/);
      const message = text.locator('xpath=..');
      expect.soft(await text.evaluate((el) => el.scrollWidth <= el.clientWidth), 'the error text fits its box').toBe(true);
      const [m, t] = await Promise.all([box(message), box(text)]);
      expect.soft(m.x, 'the error box starts inside the card').toBeGreaterThanOrEqual(r.x);
      expect.soft(m.x + m.width, 'the error box ends inside the card').toBeLessThanOrEqual(r.x + r.width);
      expect.soft(t.x + t.width, 'the text ends inside the error box').toBeLessThanOrEqual(m.x + m.width);
    });
  }
});

/** The Figma's chips (docs/DESIGN.md), as [background, text]; tokens.spec.ts checks the tokens themselves. */
const chipColours = {
  light: { running: ['#e2f0ee', '#0e6b63'], done: ['#e6f3eb', '#1b7346'], error: ['#fcebe8', '#b42318'] },
  dark: { running: ['#1a3330', '#5bbdb2'], done: ['#17301f', '#6ccb95'], error: ['#3b1d1a', '#f4877c'] },
} as const;

const hex = (rgb: string) =>
  '#' +
  (rgb.match(/\d+/g) ?? [])
    .slice(0, 3)
    .map((n) => Number(n).toString(16).padStart(2, '0'))
    .join('');
const coloursOf = async (target: Locator) =>
  (await target.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).map(hex);

for (const c of allCombos) {
  const strings = createStrings(c.locale);

  test(`Hiwar/ToolCallCard · each state's chip has its colours, and the error its box · ${c.dir} · ${c.theme}`, async ({ page }) => {
    await openStory(page, 'all-states', c);
    const states = [
      ['input-streaming', 'running', strings.toolRunning],
      ['running', 'running', strings.toolRunning],
      ['done', 'done', strings.toolDone],
      ['error', 'error', strings.toolFailed],
    ] as const;
    for (const [state, look, text] of states) {
      const chip = headerOf(card(page, state)).getByText(text, { exact: true });
      expect.soft(await coloursOf(chip), `${state} chip`).toEqual(chipColours[c.theme][look]);
    }
    // The error's own box has the same danger colours as the chip.
    const error = card(page, 'error').getByText('Search service timed out after 10 s').locator('xpath=..');
    expect.soft(await coloursOf(error), 'error box').toEqual(chipColours[c.theme].error);
  });

  test(`Hiwar/ToolCallCard · axe finds no violations, all states and in a reply · ${c.dir} · ${c.theme}`, async ({ page }) => {
    const addonAxe = watchAddonAxe(page);
    const violations: string[] = [];
    const check = async (label: string) => {
      const results = await new AxeBuilder({ page }).include('#storybook-root').analyze();
      for (const v of results.violations) violations.push(`${label}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    };

    await openStory(page, 'all-states', c);
    await check('all states');
    await openStory(page, replyStory(c), c);
    await check('in a reply');
    if (c.locale === 'ar') {
      // The finished call in the Arabic reply starts closed: open it, so its body is checked too.
      const finished = card(page, 'done');
      await headerOf(finished).click();
      await expect(finished.locator('pre')).toHaveCount(2);
      await check('in a reply, opened');
    }
    expect(violations).toEqual([]);
    expect(addonAxe()).toEqual([]);
  });
}
