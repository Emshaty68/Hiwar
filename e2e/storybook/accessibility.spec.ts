import { expect, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import { type Combo, storyUrl } from './story-url';

/**
 * T5.1: two things Storybook can show that jsdom can't. A link the sanitizer blocked says so in
 * the UI's language, with no English suffix or tooltip. And the external-link dialog holds still
 * for a person who asked for less motion (the other animations are checked where they live:
 * e2e/storybook/tool-call-card.spec.ts).
 */
const pages: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];
const STORY = 'hiwar-markdown--links-and-images';

for (const c of pages) {
  const strings = createStrings(c.locale);

  test.describe(`${c.dir}`, () => {
    test('a blocked link keeps its text and says "link blocked" in this language', async ({ page }) => {
      await page.goto(storyUrl(STORY, c));
      await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
      const blocked = page.locator('#storybook-root [data-hiwar="link-blocked"]');
      await expect(blocked).toHaveCount(1);
      await expect(blocked).toContainText(strings.linkBlocked);
      await expect(page.locator('#storybook-root')).not.toContainText('[blocked]');
      // No tooltip at all on it: the old one read "Blocked URL: undefined".
      await expect(page.locator('#storybook-root [title]')).toHaveCount(0);
      // Not a link and not a button: nothing to click.
      await expect(blocked.locator('a, button')).toHaveCount(0);
    });

    test('the external-link dialog animates in, and does not when motion is reduced', async ({ page }) => {
      const dialogAnimation = async () => {
        await page.goto(storyUrl(STORY, c));
        await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
        await page.getByRole('button', { name: 'موقع خارجي' }).click();
        const dialog = page.getByRole('dialog', { name: strings.openExternalLink });
        await expect(dialog).toBeVisible();
        return dialog.evaluate((el) => ({
          content: getComputedStyle(el).animationName,
          overlay: getComputedStyle(el.previousElementSibling ?? el).animationName,
        }));
      };

      // The control: the same dialog does animate, so the second check can't pass by looking at nothing.
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const normal = await dialogAnimation();
      expect(normal.content).not.toBe('none');

      await page.emulateMedia({ reducedMotion: 'reduce' });
      const reduced = await dialogAnimation();
      expect(reduced.content).toBe('none');
      expect(reduced.overlay).toBe('none');
    });
  });
}
