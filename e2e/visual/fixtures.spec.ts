import { expect, test } from '@playwright/test';
import { fixtures, scenarioIds } from '../../fixtures';
import { type Combo, storyUrl } from '../storybook/story-url';

/**
 * T2.2 (D10): a screenshot of every fixture in both directions, from the fixture gallery
 * (fixtures/fixtures.stories.tsx). CI compares them with the Linux baselines committed in
 * e2e/__screenshots__/linux; on your machine, `pnpm visual:baseline` then `pnpm visual`
 * compare against your own (docs/WORKFLOW.md "Visual tests").
 */
const directions: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];

for (const id of scenarioIds) {
  for (const c of directions) {
    test(`${id} · ${c.locale} · ${c.dir}`, async ({ page }) => {
      await page.goto(storyUrl(`hiwar-fixtures--${id}`, c));
      const conversation = page.getByTestId('fixture');
      // Storybook's first load is heavy; same 15 s allowance as the other specs.
      await expect(conversation.locator('[data-role="assistant"]')).toBeVisible({ timeout: 15_000 });
      if (fixtures[id].reply.includes('```')) {
        // Shiki loads on demand: wait for the highlighted code, not the plain text before it.
        await expect(conversation.locator('[data-streamdown="code-block-body"] span[style*="--sdm-c"]').first()).toBeAttached({
          timeout: 15_000,
        });
      }
      await page.evaluate(() => document.fonts.ready);
      await expect(conversation).toHaveScreenshot(`${id}-${c.dir}.png`);
    });
  }
}
