import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T4.1: the user's message and its editing box in a real browser, for what jsdom can't measure:
 * where the bubble, the Edit button and the box sit in each direction, how the box grows, its
 * colours in both themes, and a phone's width. Keys, IME, direction and the handlers are unit-tested
 * (registry/hiwar/ui/user-message.test.tsx); the whole flow against the demo is e2e/edit.spec.ts.
 */
const pages: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];
const allCombos: Combo[] = [...pages, ...pages.map((c) => ({ ...c, theme: 'dark' as const }))];

async function openStory(page: Page, id: string, c: Combo) {
  await page.goto(storyUrl(`hiwar-usermessage--${id}`, c));
  await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
}

type Box = { x: number; y: number; width: number; height: number };
const boxOf = async (locator: Locator): Promise<Box> => (await locator.boundingBox())!;
const css = (locator: Locator, property: string) =>
  locator.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);

/** A design token as the browser computes it, to compare with what an element drew. */
const token = (page: Page, name: string, property: 'background-color' | 'border-top-color' = 'background-color') =>
  page.evaluate(
    ([variable, prop]) => {
      const probe = document.createElement('div');
      probe.style.cssText = prop === 'background-color' ? `position:fixed;background-color:var(${variable})` : `position:fixed;border:1px solid var(${variable})`;
      document.body.append(probe);
      const value = getComputedStyle(probe).getPropertyValue(prop);
      probe.remove();
      return value;
    },
    [name, property] as const,
  );

for (const c of pages) {
  const strings = createStrings(c.locale);
  const editName = c.locale === 'ar' ? 'تعديل' : 'Edit';

  test.describe(`Hiwar/UserMessage · ${c.locale} · ${c.dir}`, () => {
    test('the bubble sits at the end of the column, with Edit under it on the same edge', async ({ page }) => {
      await openStory(page, 'default', c);
      const root = page.locator('[data-hiwar="message"][data-role="user"]');
      const bubble = root.locator('p').first().locator('..');
      const edit = page.getByRole('button', { name: editName, exact: true });
      const column = await boxOf(root);
      const b = await boxOf(bubble);
      const e = await boxOf(edit);

      const endEdge = (box: Box) => (c.dir === 'ltr' ? box.x + box.width : box.x);
      expect(Math.abs(endEdge(b) - endEdge(column))).toBeLessThanOrEqual(1);
      expect(Math.abs(endEdge(e) - endEdge(column))).toBeLessThanOrEqual(1);
      expect(e.y).toBeGreaterThan(b.y + b.height - 1);
      expect(e.y - (b.y + b.height)).toBeLessThanOrEqual(8);
    });

    test('a long message wraps inside 80 % of the column', async ({ page }) => {
      await openStory(page, 'long-text', c);
      const root = page.locator('[data-hiwar="message"][data-role="user"]');
      const column = await boxOf(root);
      const bubble = await boxOf(root.locator('p').first().locator('..'));
      expect(bubble.width).toBeLessThanOrEqual(column.width * 0.8 + 1);
      expect(bubble.width).toBeGreaterThan(column.width * 0.79);
    });

    test('Edit swaps the bubble for the box, which spans the column and opens focused', async ({ page }) => {
      await openStory(page, 'editing', c);
      const root = page.locator('[data-hiwar="message"][data-role="user"]');
      const editor = page.getByRole('group', { name: strings.editMessage });
      await expect(editor).toBeVisible();
      await expect(page.getByRole('textbox', { name: strings.editMessage })).toBeFocused();
      await expect(root.locator('p')).toHaveCount(0);
      await expect(page.getByRole('button', { name: editName, exact: true })).toHaveCount(0);

      const column = await boxOf(root);
      const box = await boxOf(editor);
      expect(Math.abs(box.width - column.width)).toBeLessThanOrEqual(1);
      // 1 px border and 12 px padding around the text; 12 px between the text and the buttons.
      const textarea = await boxOf(page.getByRole('textbox', { name: strings.editMessage }));
      expect(textarea.y - box.y).toBe(13);
      expect(textarea.x - box.x).toBe(13);
      const buttonTop = (await boxOf(page.getByRole('button', { name: strings.cancel, exact: true }))).y;
      expect(buttonTop - (textarea.y + textarea.height)).toBe(12);
      // Cancel and Send are on the end side, Send nearest the end, 13 px from the box's edge.
      const sendBox = await boxOf(page.getByRole('button', { name: strings.send, exact: true }));
      const inset = c.dir === 'ltr' ? box.x + box.width - (sendBox.x + sendBox.width) : sendBox.x - box.x;
      expect(inset).toBe(13);
      const cancel = await boxOf(page.getByRole('button', { name: strings.cancel, exact: true }));
      const send = await boxOf(page.getByRole('button', { name: strings.send, exact: true }));
      if (c.dir === 'ltr') expect(send.x).toBeGreaterThan(cancel.x);
      else expect(send.x).toBeLessThan(cancel.x);
      // Focus rings the whole box, as the Composer's does.
      await expect(editor).not.toHaveCSS('box-shadow', 'none');
    });

    test('the box grows a line at a time up to eight lines, then scrolls', async ({ page }) => {
      await openStory(page, 'editing', c);
      const textarea = page.getByRole('textbox', { name: strings.editMessage });
      await textarea.fill('line 1');
      expect((await boxOf(textarea)).height).toBe(24);
      for (let line = 2; line <= 12; line++) {
        await page.keyboard.press('Shift+Enter');
        await page.keyboard.type(`line ${line}`);
        if (line === 3) expect((await boxOf(textarea)).height).toBe(72);
      }
      expect((await boxOf(textarea)).height).toBe(192);
      expect(await textarea.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    });

    test('Send waits for a change, then sends; Escape gives focus back to Edit', async ({ page }) => {
      await openStory(page, 'try-it', c);
      await page.getByRole('button', { name: editName, exact: true }).click();
      const textarea = page.getByRole('textbox', { name: strings.editMessage });
      const send = page.getByRole('button', { name: strings.send, exact: true });
      await expect(send).toBeDisabled();

      await textarea.press('Escape');
      await expect(page.getByRole('button', { name: editName, exact: true })).toBeFocused();

      await page.getByRole('button', { name: editName, exact: true }).click();
      await page.getByRole('textbox', { name: strings.editMessage }).fill('A new question');
      await expect(send).toBeEnabled();
      await send.click();
      await expect(page.getByRole('group', { name: strings.editMessage })).toHaveCount(0);
      await expect(page.locator('[data-hiwar="message"][data-role="user"] p')).toHaveText('A new question');
    });

    test('at a phone’s width the box stays inside the screen', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 700 });
      await openStory(page, 'editing-long-text', c);
      const editor = page.getByRole('group', { name: strings.editMessage });
      const box = await boxOf(editor);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      for (const name of [strings.cancel, strings.send]) {
        const button = await boxOf(page.getByRole('button', { name, exact: true }));
        expect(button.x).toBeGreaterThanOrEqual(box.x);
        expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width + 1);
      }
    });
  });
}

for (const c of allCombos) {
  const strings = createStrings(c.locale);
  test.describe(`Hiwar/UserMessage · ${c.locale} · ${c.theme}`, () => {
    test('the box is the Composer’s card with Send in the primary colour', async ({ page }) => {
      await openStory(page, 'editing', c);
      const editor = page.getByRole('group', { name: strings.editMessage });
      // Unfocused: a focused box draws its border in the ring colour.
      await page.getByRole('textbox', { name: strings.editMessage }).blur();
      expect(await css(editor, 'background-color')).toBe(await token(page, '--card'));
      expect(await css(editor, 'border-top-color')).toBe(await token(page, '--input', 'border-top-color'));
      expect(await css(editor, 'border-top-left-radius')).toBe('20px');
      expect(await css(page.getByRole('textbox', { name: strings.editMessage }), 'background-color')).toBe('rgba(0, 0, 0, 0)');
      await page.getByRole('textbox', { name: strings.editMessage }).fill('Changed');
      expect(await css(page.getByRole('button', { name: strings.send, exact: true }), 'background-color')).toBe(
        await token(page, '--primary'),
      );
    });

    test('has no accessibility violations: bubble with Edit, and the open box', async ({ page }) => {
      const addonAxe = watchAddonAxe(page);
      for (const id of ['default', 'editing', 'editing-long-text']) {
        await openStory(page, id, c);
        const violations = (await new AxeBuilder({ page }).include('#storybook-root').analyze()).violations.map(
          (v) => `${id}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        );
        expect(violations).toEqual([]);
      }
      expect(addonAxe()).toEqual([]);
    });
  });
}
