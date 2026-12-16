// The demo's theme (T5.3): follows the OS on a first visit, a switch overrides it and is remembered,
// nothing flashes light before the page paints, and the dark page passes axe. The Storybook theme
// tokens are tested in e2e/storybook; this is the demo page.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const switchName = { ar: 'الوضع الداكن', en: 'Dark theme' } as const;
const isDark = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.classList.contains('dark'));

for (const locale of ['ar', 'en'] as const) {
  test.describe(`demo theme · ${locale}`, () => {
    test('a dark OS gets the dark page on first paint, a light OS the light one', async ({ browser }) => {
      for (const [scheme, dark] of [['dark', true], ['light', false]] as const) {
        const context = await browser.newContext({ colorScheme: scheme });
        const page = await context.newPage();
        // The class is there before any script of the app runs: read it as the document starts.
        await page.addInitScript(() => {
          document.addEventListener('DOMContentLoaded', () => {
            (window as unknown as { __darkAtLoad: boolean }).__darkAtLoad = document.documentElement.classList.contains('dark');
          });
        });
        await page.goto(`/${locale}/demo`);
        expect(await page.evaluate(() => (window as unknown as { __darkAtLoad: boolean }).__darkAtLoad)).toBe(dark);
        expect(await isDark(page)).toBe(dark);
        await expect(page.getByRole('button', { name: switchName[locale] })).toHaveAttribute('aria-pressed', String(dark));
        await context.close();
      }
    });

    test('the switch overrides the OS, keeps one name, and the choice survives a reload', async ({ browser }) => {
      const context = await browser.newContext({ colorScheme: 'light' });
      const page = await context.newPage();
      await page.goto(`/${locale}/demo`);
      const toggle = page.getByRole('button', { name: switchName[locale] });
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');

      await toggle.click();
      expect(await isDark(page)).toBe(true);
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

      await page.reload();
      expect(await isDark(page)).toBe(true);
      await expect(page.getByRole('button', { name: switchName[locale] })).toHaveAttribute('aria-pressed', 'true');
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(background);

      // And back: a saved "light" beats a dark OS.
      await page.getByRole('button', { name: switchName[locale] }).click();
      expect(await isDark(page)).toBe(false);
      await context.close();

      const dark = await browser.newContext({ colorScheme: 'dark' });
      const darkPage = await dark.newPage();
      await darkPage.goto(`/${locale}/demo`);
      await darkPage.getByRole('button', { name: switchName[locale] }).click(); // dark OS: now light
      expect(await isDark(darkPage)).toBe(false);
      await darkPage.reload();
      expect(await isDark(darkPage)).toBe(false);
      await dark.close();
    });

    test('with no saved choice the page follows the OS while it is open', async ({ browser }) => {
      const context = await browser.newContext({ colorScheme: 'light' });
      const page = await context.newPage();
      await page.goto(`/${locale}/demo`);
      expect(await isDark(page)).toBe(false);
      // The page listens for the change once React has hydrated it.
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('button', { name: switchName[locale] })).toBeEnabled();
      await page.emulateMedia({ colorScheme: 'dark' });
      await expect.poll(() => isDark(page)).toBe(true);
      await context.close();
    });

    test('the dark page has no axe violations, empty and after a reply', async ({ browser }) => {
      const context = await browser.newContext({ colorScheme: 'dark' });
      const page = await context.newPage();
      await page.goto(`/${locale}/demo`);
      expect(await isDark(page)).toBe(true);
      const empty = await new AxeBuilder({ page }).analyze();
      expect(empty.violations.map((v) => v.id)).toEqual([]);

      // A recorded reply (opened by link, its question in the box) for the second check.
      await page.goto(`/${locale}/demo?scenario=${locale}-basic`);
      await page.getByRole('button', { name: /^(Send|إرسال)$/ }).click();
      await expect(page.getByRole('button', { name: /^(Retry|إعادة المحاولة)$/ })).toBeVisible({ timeout: 20_000 });
      const replied = await new AxeBuilder({ page }).analyze();
      expect(replied.violations.map((v) => v.id)).toEqual([]);
      await context.close();
    });
  });
}
