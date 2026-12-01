import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * T0.4: the CSS tokens match the Figma values (docs/DESIGN.md) in both themes,
 * the fonts are loaded, and axe finds no colour-contrast violations.
 * Runs in all four direction × theme combinations.
 */
const combos = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'ar', dir: 'rtl', theme: 'dark' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'dark' },
] as const;

for (const c of combos) {
  test.describe(`Foundations/Tokens · ${c.dir} · ${c.theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(
        `/iframe.html?id=foundations-tokens--tokens&viewMode=story&globals=locale:${c.locale};dir:${c.dir};theme:${c.theme}`,
      );
      // Storybook's first load is heavy (it failed once at 5 s on a cold, busy machine); give it 15 s.
      await expect(page.locator('[data-token]')).toHaveCount(19, { timeout: 15_000 });
      await page.evaluate(() => document.fonts.ready);
    });

    test('every token computes to its Figma value', async ({ page }) => {
      const mismatches = await page.locator('[data-token]').evaluateAll((els, theme) => {
        const toHex = (rgb: string) =>
          '#' +
          (rgb.match(/\d+/g) ?? [])
            .slice(0, 3)
            .map((n) => Number(n).toString(16).padStart(2, '0'))
            .join('');
        return els
          .map((el) => {
            const expected = el.getAttribute(theme === 'dark' ? 'data-dark' : 'data-light');
            const actual = toHex(getComputedStyle(el).backgroundColor);
            return { token: el.getAttribute('data-token'), expected, actual };
          })
          .filter((r) => r.expected !== r.actual);
      }, c.theme);
      expect(mismatches).toEqual([]);
    });

    test('Plex Sans, Noto Sans Arabic and Plex Mono are loaded', async ({ page }) => {
      const loaded = await page.evaluate(() =>
        [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')),
      );
      expect(loaded.some((f) => /IBM Plex Sans/i.test(f))).toBe(true);
      expect(loaded.some((f) => /Noto Sans Arabic/i.test(f))).toBe(true);
      expect(loaded.some((f) => /IBM Plex Mono/i.test(f))).toBe(true);
    });

    test('no colour-contrast violations (axe)', async ({ page }) => {
      const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      expect(results.violations.map((v) => v.nodes.map((n) => n.target.join(' ')))).toEqual([]);
    });
  });
}
