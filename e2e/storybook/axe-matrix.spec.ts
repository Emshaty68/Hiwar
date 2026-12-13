import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T5.1: axe over every story in the four combinations (Arabic and English, light and dark). The
 * list comes from Storybook's own index, so a story added later is checked without anyone
 * remembering to add it here. The component specs keep their own axe checks for the states that
 * need a click first (an open dialog, a popover); this one covers what every story shows when it
 * loads.
 *
 * A story that can't pass goes in `EXCLUDED` with the reason, never silently.
 */
const combos: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
  { locale: 'ar', dir: 'rtl', theme: 'dark' },
  { locale: 'en', dir: 'ltr', theme: 'dark' },
];

/** story id → why axe is not run on it. */
const EXCLUDED: Record<string, string> = {};

for (const c of combos) {
  test(`axe finds no violations in any story · ${c.dir} · ${c.theme}`, async ({ page }) => {
    test.setTimeout(480_000);
    const addonAxe = watchAddonAxe(page);
    const index = (await (await page.request.get('/index.json')).json()) as { entries: Record<string, { id: string; type: string }> };
    const ids = Object.values(index.entries)
      .filter((entry) => entry.type === 'story' && !(entry.id in EXCLUDED))
      .map((entry) => entry.id);
    // Not a check of the count itself: it only stops this test from passing with an empty list.
    expect(ids.length).toBeGreaterThan(50);

    const violations: string[] = [];
    for (const id of ids) {
      await page.goto(storyUrl(id, c));
      await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
      const results = await new AxeBuilder({ page }).include('#storybook-root').analyze();
      for (const v of results.violations) violations.push(`${id}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    }
    expect(violations).toEqual([]);
    expect(addonAxe()).toEqual([]);
  });
}
