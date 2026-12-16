import { expect, type Page, test } from '@playwright/test';
import { fixtures, type ScenarioId } from '../fixtures';
import { createStrings } from '../registry/hiwar/core/strings';
import type { Locale } from '../registry/hiwar/core/types';

/**
 * T4.2: attaching files in the demo, through the real Composer, hook and replay route: the file
 * chooser, paste and drop add chips; what is sent carries the files; the question shows them. The
 * chips' look is e2e/storybook/composer-attachments.spec.ts; the rules are unit-tested.
 */
const REPLY_TIMEOUT = { timeout: 15_000 };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const pages: { locale: Locale; scenario: ScenarioId }[] = [
  { locale: 'ar', scenario: 'ar-basic' },
  { locale: 'en', scenario: 'en-basic' },
];

type Part = { type: string; text?: string; mediaType?: string; filename?: string; url?: string };

function demo(page: Page, locale: Locale) {
  const strings = createStrings(locale);
  return {
    strings,
    box: page.getByRole('textbox', { name: strings.composerPlaceholder }),
    attach: page.getByRole('button', { name: strings.attach }),
    send: page.getByRole('button', { name: strings.send, exact: true }),
    chips: page.locator('[data-hiwar="attachment"]'),
    questions: page.locator('[data-hiwar="message"][data-role="user"]'),
    replies: page.locator('[data-hiwar="message"][data-role="assistant"]'),
  };
}

function recordRequests(page: Page) {
  const bodies: { messages: { role: string; parts: Part[] }[] }[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/api/chat')) bodies.push(request.postDataJSON());
  });
  return bodies;
}

for (const p of pages) {
  const fixture = fixtures[p.scenario];

  test.describe(`/${p.locale}: ${p.scenario}`, () => {
    test('a file picked in the chooser is sent with the question and shown in it', async ({ page }) => {
      const bodies = recordRequests(page);
      await page.goto(`/${p.locale}/demo?scenario=${p.scenario}`);
      const d = demo(page, p.locale);

      const chooser = page.waitForEvent('filechooser');
      await d.attach.click();
      await (await chooser).setFiles([
        { name: 'photo.png', mimeType: 'image/png', buffer: PNG },
        { name: 'brief.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
      ]);
      await expect(d.chips).toHaveCount(2);

      await d.send.click();
      // The chips go with the message, the box empties, and focus stays in the box.
      await expect(d.chips).toHaveCount(0);
      await expect(d.box).toHaveValue('');
      await expect(d.box).toBeFocused();

      // The question shows the picture and the other file's name, then its text.
      await expect(d.questions).toHaveCount(1);
      await expect(d.questions.first().getByRole('img', { name: 'photo.png' })).toHaveJSProperty('naturalWidth', 1);
      await expect(d.questions.first().getByText('brief.pdf')).toBeVisible();
      await expect(d.questions.first()).toContainText(fixture.prompt);
      await expect(d.replies.first()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      // A message with files can't be edited: an edit would drop them.
      await expect(page.getByRole('button', { name: d.strings.edit, exact: true })).toHaveCount(0);

      const parts = bodies.at(-1)!.messages[0]!.parts;
      expect(parts.map((part) => part.type)).toEqual(['file', 'file', 'text']);
      expect(parts[0]).toMatchObject({ filename: 'photo.png', mediaType: 'image/png' });
      expect(parts[0]!.url).toBe(`data:image/png;base64,${PNG.toString('base64')}`);
      expect(parts[1]).toMatchObject({ filename: 'brief.pdf', mediaType: 'application/pdf' });
    });

    test('files alone make a message: Send is on with an empty box, and no text goes with them', async ({ page }) => {
      const bodies = recordRequests(page);
      await page.goto(`/${p.locale}/demo?scenario=${p.scenario}`);
      const d = demo(page, p.locale);
      await d.box.fill('');
      await expect(d.send).toBeDisabled();

      const chooser = page.waitForEvent('filechooser');
      await d.attach.click();
      await (await chooser).setFiles([{ name: 'photo.png', mimeType: 'image/png', buffer: PNG }]);
      await expect(d.send).toBeEnabled();
      await d.box.press('Enter');

      await expect(d.questions.first().getByRole('img', { name: 'photo.png' })).toBeVisible();
      await expect(d.replies.first()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      expect(bodies.at(-1)!.messages[0]!.parts.map((part) => part.type)).toEqual(['file']);
    });

    test('a file the Composer turns away stays as a red chip, is never sent, and goes with Remove', async ({ page }) => {
      const bodies = recordRequests(page);
      await page.goto(`/${p.locale}/demo?scenario=${p.scenario}`);
      const d = demo(page, p.locale);
      const chooser = page.waitForEvent('filechooser');
      await d.attach.click();
      await (await chooser).setFiles([
        { name: 'archive.zip', mimeType: 'application/zip', buffer: Buffer.alloc(10) },
        { name: 'huge.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(4_000_001) },
      ]);
      await expect(d.chips.getByRole('alert')).toHaveText([d.strings.unsupportedFileType, d.strings.fileTooLarge(4_000_000)]);

      await d.box.press('Enter');
      await expect(d.replies.first()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      expect(bodies.at(-1)!.messages[0]!.parts.map((part) => part.type)).toEqual(['text']);

      // After sending, the red chips are gone with the rest.
      await expect(d.chips).toHaveCount(0);
    });

    test('Remove takes a chip off and gives focus back to the box', async ({ page }) => {
      await page.goto(`/${p.locale}/demo?scenario=${p.scenario}`);
      const d = demo(page, p.locale);
      const chooser = page.waitForEvent('filechooser');
      await d.attach.click();
      await (await chooser).setFiles([{ name: 'photo.png', mimeType: 'image/png', buffer: PNG }]);
      await page.getByRole('button', { name: `${d.strings.removeAttachment}: photo.png` }).click();
      await expect(d.chips).toHaveCount(0);
      await expect(d.box).toBeFocused();
    });

    test('a screenshot pasted into the box is attached, and dropping files on it attaches them', async ({ page }) => {
      await page.goto(`/${p.locale}/demo?scenario=${p.scenario}`);
      const d = demo(page, p.locale);
      await d.box.click();
      await d.box.evaluate((box) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File(['x'], 'screenshot.png', { type: 'image/png' }));
        box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
      });
      await expect(d.chips).toHaveCount(1);
      await expect(d.chips.first()).toContainText('screenshot.png');

      const data = await page.evaluateHandle(() => {
        const transfer = new DataTransfer();
        transfer.items.add(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
        return transfer;
      });
      await page.locator('[data-hiwar="composer"]').dispatchEvent('drop', { dataTransfer: data });
      await expect(d.chips).toHaveCount(2);
      await expect(d.chips.nth(1)).toContainText('notes.txt');
    });
  });
}
