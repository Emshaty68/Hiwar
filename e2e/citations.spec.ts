import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fixtures } from '../fixtures';
import { createStrings } from '../registry/hiwar/core/strings';

/**
 * T2.3: the citations fixture in the demo, through the real replay route. The sources arrive as
 * parts before the text; each [n] becomes a marker that previews its source, and the sources are
 * listed under the reply. Storybook e2e covers where the preview sits, touch and both themes
 * (e2e/storybook/citation.spec.ts).
 */
const REPLY_TIMEOUT = { timeout: 15_000 };

for (const [locale, pickerLabel] of [
  ['ar', 'السيناريو'],
  ['en', 'Scenario'],
] as const) {
  test(`/${locale}: ar-citations shows markers for [1] and [2], their previews, and the sources under the reply`, async ({
    page,
  }) => {
    const strings = createStrings(locale);
    await page.goto(`/${locale}/demo`);
    await page.getByRole('combobox', { name: pickerLabel }).selectOption('ar-citations');
    const box = page.getByRole('textbox', { name: strings.composerPlaceholder });
    await expect(box).toHaveValue(fixtures['ar-citations'].prompt);
    await box.press('Enter');
    const reply = page.locator('[data-hiwar="message"][data-role="assistant"]');
    await expect(reply).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);

    const markers = reply.locator('[data-hiwar="citation"]');
    await expect(markers).toHaveText(['1', '1', '2', '2']);
    for (const [i, n] of [1, 1, 2, 2].entries()) await expect(markers.nth(i)).toHaveAccessibleName(strings.source(n));
    await expect(reply).not.toContainText('[');

    await markers.nth(3).hover();
    const preview = page.getByRole('dialog', { name: 'الدرس 4: التأثيرات الجانبية' });
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await expect(preview.getByRole('link', { name: strings.openSource })).toHaveAttribute('href', 'https://example.com/lessons/4');
    await expect(preview).toContainText('example.com/lessons/4');
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();

    await reply.getByRole('button', { name: strings.sources(2) }).click();
    await expect(reply.getByRole('list').getByRole('link')).toHaveText(['useEffect – React', 'الدرس 4: التأثيرات الجانبية']);
  });
}
