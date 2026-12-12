import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T4.2: the Composer's attachment chips in a real browser: where they sit, how they read in both
 * directions and themes, and that a drag over the box shows. What the rules accept and turn away
 * is unit-tested (composer-attachments.test.tsx); the whole path through the demo is e2e/attachments.spec.ts.
 */
const combos: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
  { locale: 'ar', dir: 'rtl', theme: 'dark' },
  { locale: 'en', dir: 'ltr', theme: 'dark' },
];

// A real 1 × 1 PNG, so the thumbnail loads.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function open(page: Page, id: string, c: Combo) {
  const axe = watchAddonAxe(page);
  await page.goto(storyUrl(`hiwar-composer--${id}`, c));
  await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
  return axe;
}

const fileInput = (page: Page) => page.locator('[data-hiwar="file-input"]');

for (const c of combos) {
  const strings = createStrings(c.locale);
  test.describe(`Hiwar/Composer · attachments · ${c.locale} · ${c.theme}`, () => {
    test('shows a thumbnail chip, a file chip and a red chip with the reason, above the text, with nothing for axe to flag', async ({ page }) => {
      await open(page, 'attachments', c);
      await fileInput(page).setInputFiles([
        { name: 'photo.png', mimeType: 'image/png', buffer: PNG },
        { name: 'brief.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(2_000_000) },
        { name: 'archive.zip', mimeType: 'application/zip', buffer: Buffer.alloc(10) },
      ]);

      const chips = page.locator('[data-hiwar="attachment"]');
      await expect(chips).toHaveCount(3);
      await expect(chips.nth(0).locator('img')).toBeVisible();
      await expect(chips.nth(0).locator('img')).toHaveJSProperty('naturalWidth', 1);
      await expect(chips.nth(1)).toContainText(c.locale === 'ar' ? 'ميغابايت' : 'MB');
      await expect(chips.nth(2)).toHaveAttribute('data-problem', 'type');
      await expect(chips.nth(2)).toContainText(strings.unsupportedFileType);

      // The chips sit above the text, inside the box, and don't spill out of it.
      const form = (await page.locator('[data-hiwar="composer"]').boundingBox())!;
      const list = (await page.locator('[data-hiwar="attachments"]').boundingBox())!;
      const text = (await page.getByRole('textbox').boundingBox())!;
      expect(list.y + list.height).toBeLessThanOrEqual(text.y);
      expect(list.x).toBeGreaterThanOrEqual(form.x);
      expect(list.x + list.width).toBeLessThanOrEqual(form.x + form.width);

      // The red chip reads in the danger colour, and the rest do not.
      const border = (n: number) => chips.nth(n).evaluate((el) => getComputedStyle(el).borderTopColor);
      expect(await border(2)).not.toBe(await border(1));

      const results = await new AxeBuilder({ page }).include('#storybook-root').analyze();
      expect(results.violations).toEqual([]);
    });

    test('lays the chips out from the start side and the remove button at the end of each chip', async ({ page }) => {
      await open(page, 'attachments', c);
      await fileInput(page).setInputFiles([{ name: 'photo.png', mimeType: 'image/png', buffer: PNG }]);
      const chip = (await page.locator('[data-hiwar="attachment"]').boundingBox())!;
      const remove = (await page.getByRole('button', { name: new RegExp(strings.removeAttachment) }).boundingBox())!;
      const form = (await page.locator('[data-hiwar="composer"]').boundingBox())!;
      if (c.dir === 'rtl') {
        expect(form.x + form.width - (chip.x + chip.width)).toBeLessThan(20);
        expect(remove.x).toBeLessThan(chip.x + chip.width / 2);
      } else {
        expect(chip.x - form.x).toBeLessThan(20);
        expect(remove.x).toBeGreaterThan(chip.x + chip.width / 2);
      }
      // Name (20) over size (16), 4 px padding and the 1 px border: 46 px, taller than the 32 px thumbnail.
      expect(chip.height).toBe(46);
    });

    test('shows the drop state while files are dragged over the box, and drops them as chips', async ({ page }) => {
      await open(page, 'attachments', c);
      const form = page.locator('[data-hiwar="composer"]');
      const data = await page.evaluateHandle(() => {
        const transfer = new DataTransfer();
        transfer.items.add(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
        return transfer;
      });
      await form.dispatchEvent('dragenter', { dataTransfer: data });
      await expect(form).toHaveAttribute('data-dragging', 'true');
      await expect(form).toHaveCSS('border-top-style', 'dashed');
      await form.dispatchEvent('drop', { dataTransfer: data });
      await expect(form).not.toHaveAttribute('data-dragging');
      await expect(page.locator('[data-hiwar="attachment"]')).toHaveCount(1);
      await expect(page.locator('[data-hiwar="attachment"]')).toContainText('notes.txt');
    });

    test('names each rule it enforces, in the language of the page', async ({ page }) => {
      await open(page, 'attachment-rules', c);
      await fileInput(page).setInputFiles([
        { name: 'photo.png', mimeType: 'image/png', buffer: PNG },
        { name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(2000) },
        { name: '1.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10) },
        { name: '2.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10) },
        { name: '3.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10) },
      ]);
      const reasons = page.locator('[data-hiwar="attachment"] [role="alert"]');
      await expect(reasons).toHaveText([
        strings.unsupportedFileType,
        strings.fileTooLarge(1000),
        strings.tooManyFiles(2),
      ]);
    });
  });
}
