import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T1.6: the Composer in a real browser, for what jsdom can't measure (AUDIT R9): its height as it
 * grows, no jump when Send becomes Stop, and a real double-click on Send. Keys, IME composition,
 * direction and states are unit-tested (registry/hiwar/ui/composer.test.tsx).
 */
const pages: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];
const allCombos: Combo[] = [...pages, ...pages.map((c) => ({ ...c, theme: 'dark' as const }))];

async function openStory(page: Page, id: string, c: Combo) {
  await page.goto(storyUrl(`hiwar-composer--${id}`, c));
  // Storybook's first load is heavy; same 15 s allowance as the other Storybook specs.
  await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
}

const height = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().height);

type Box = { x: number; y: number; width: number; height: number };
const middleOf = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const contains = (b: Box, p: { x: number; y: number }) =>
  p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;

for (const c of pages) {
  const strings = createStrings(c.locale);

  test.describe(`Hiwar/Composer · ${c.locale} · ${c.dir}`, () => {
    test('grows a line at a time up to eight lines, then scrolls; focusing it rings the whole box', async ({ page }) => {
      await openStory(page, 'empty', c);
      const box = page.getByRole('textbox', { name: strings.composerPlaceholder });
      expect(await height(box)).toBe(24);

      await box.click();
      await expect(page.locator('[data-hiwar="composer"]')).not.toHaveCSS('box-shadow', 'none');

      await page.keyboard.type('line 1');
      for (let line = 2; line <= 12; line++) {
        await page.keyboard.press('Shift+Enter');
        await page.keyboard.type(`line ${line}`);
        if (line === 3) expect(await height(box)).toBe(72);
      }
      expect(await height(box)).toBe(192);
      expect(await box.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    });

    test('sends on Enter; Stop appears where Send was without moving the box, and gives focus back', async ({ page }) => {
      await openStory(page, 'try-it', c);
      const box = page.getByRole('textbox', { name: strings.composerPlaceholder });
      const form = page.locator('[data-hiwar="composer"]');
      const before = await height(form);

      await box.fill('ما الفرق بين useEffect و useLayoutEffect؟');
      const send = (await page.getByRole('button', { name: strings.send }).boundingBox())!;
      await box.press('Enter');
      await expect(page.getByTestId('sent').getByRole('listitem')).toHaveText(['ما الفرق بين useEffect و useLayoutEffect؟']);
      const stop = page.getByRole('button', { name: strings.stop });
      await expect(stop).toBeVisible();
      await expect(box).toHaveValue('');
      expect(await height(form)).toBe(before);
      // What the double-click guard is for: Stop is under the pointer that just clicked Send.
      expect(contains((await stop.boundingBox())!, middleOf(send)), 'Stop covers the middle of where Send was').toBe(true);

      // Past the double-click guard (STOP_GUARD_MS in composer.tsx): this is a deliberate Stop.
      await page.waitForTimeout(450);
      await stop.click();
      await expect(page.getByRole('button', { name: strings.send })).toBeVisible();
      await expect(box).toBeFocused();
      expect(await height(form)).toBe(before);
    });

    test('a double-click on Send sends once and does not stop the reply it started', async ({ page }) => {
      await openStory(page, 'try-it', c);
      await page.getByRole('textbox', { name: strings.composerPlaceholder }).fill('Hi');
      // The second click lands on Stop, which replaced Send under the pointer.
      await page.getByRole('button', { name: strings.send }).dblclick();

      await expect(page.getByTestId('sent').getByRole('listitem')).toHaveCount(1);
      // The story's reply lasts 3 s: still streaming well after the double-click.
      await page.waitForTimeout(600);
      await expect(page.getByRole('button', { name: strings.stop })).toBeVisible();
    });

    test('a reply that ends while Stop has keyboard focus leaves focus in the box', async ({ page }) => {
      await openStory(page, 'try-it', c);
      const box = page.getByRole('textbox', { name: strings.composerPlaceholder });
      await box.fill('Hi');
      await box.press('Enter');
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name: strings.stop })).toBeFocused();

      // The story's reply ends on its own after 3 s; Stop goes away with focus on it.
      await expect(page.getByRole('button', { name: strings.send })).toBeVisible({ timeout: 5_000 });
      await expect(box).toBeFocused();
    });
  });
}

const stories = ['empty', 'arabic-text', 'mostly-arabic', 'long-text', 'streaming', 'narrow'];

for (const c of allCombos) {
  test(`Hiwar/Composer · axe finds no violations · ${c.dir} · ${c.theme}`, async ({ page }) => {
    test.slow(); // several stories in one test
    const addonAxe = watchAddonAxe(page);
    const violations: string[] = [];
    for (const id of stories) {
      await openStory(page, id, c);
      const results = await new AxeBuilder({ page }).include('#storybook-root').analyze();
      for (const v of results.violations) violations.push(`${id}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    }
    expect(violations).toEqual([]);
    expect(addonAxe(), "Storybook's a11y addon ran its own axe alongside ours").toEqual([]);
  });
}
