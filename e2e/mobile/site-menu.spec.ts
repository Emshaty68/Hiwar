import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** The home page's and docs' header on a phone: the links are behind a menu button. */

const header = {
  ar: { menu: 'القائمة', theme: 'الوضع الداكن', other: 'English', links: ['العرض التوضيحي', 'التوثيق', 'Storybook', 'GitHub'] },
  en: { menu: 'Menu', theme: 'Dark theme', other: 'العربية', links: ['Demo', 'Docs', 'Storybook', 'GitHub'] },
} as const;

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const locale of ['ar', 'en'] as const) {
  const text = header[locale];

  test.describe(`/${locale} header on a phone`, () => {
    test('language, theme and menu stay in the header; the links are in the menu', async ({ page }) => {
      await page.goto(`/${locale}`);
      const bar = page.locator('header');
      const menu = bar.getByRole('button', { name: text.menu });
      await expect(bar.getByRole('link', { name: text.other })).toBeVisible();
      await expect(bar.getByRole('button', { name: text.theme })).toBeVisible();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      for (const name of text.links) await expect(bar.getByRole('link', { name, exact: true })).toBeHidden();

      // One row, also on the narrowest phones.
      await page.setViewportSize({ width: 320, height: 700 });
      expect((await bar.boundingBox())!.height).toBeLessThan(70);
      expect(await noSidewaysScroll(page)).toBe(true);

      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      for (const name of text.links) await expect(bar.getByRole('link', { name, exact: true })).toBeVisible();
      expect(await noSidewaysScroll(page)).toBe(true);
      const results = await new AxeBuilder({ page }).include('header').analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });

    test('closes on Escape, on a tap outside and on tabbing out', async ({ page }) => {
      await page.goto(`/${locale}`);
      const menu = page.getByRole('button', { name: text.menu });
      const open = () => expect(menu).toHaveAttribute('aria-expanded', 'true');
      const closed = () => expect(menu).toHaveAttribute('aria-expanded', 'false');

      await menu.click();
      await open();
      await page.keyboard.press('Escape');
      await closed();
      await expect(menu).toBeFocused();

      await menu.click();
      await page.touchscreen.tap(190, 700); // below the open list
      await closed();

      await menu.click();
      // Down the list, then past its end.
      for (let i = 0; i < text.links.length; i += 1) await page.keyboard.press('Tab');
      await open();
      await page.keyboard.press('Tab');
      await closed();
    });

    test('a link in the menu opens its page in the same tab, with the menu closed', async ({ page }) => {
      await page.goto(`/${locale}`);
      const menu = page.getByRole('button', { name: text.menu });
      await menu.click();
      await page.locator('header').getByRole('link', { name: text.links[1], exact: true }).click();
      await expect(page).toHaveURL(/\/en\/docs$/);
      // The docs are English only, whichever language you came from.
      const onDocs = page.getByRole('button', { name: header.en.menu });
      await expect(onDocs).toHaveAttribute('aria-expanded', 'false');

      // Open it here, then go back: it must not come along open.
      await onDocs.click();
      await page.goBack();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
    });
  });
}
