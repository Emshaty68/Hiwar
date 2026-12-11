import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { fixtures } from '../../fixtures';
import { createStrings } from '../../registry/hiwar/core/strings';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T1.4: the Markdown component in a real browser, for what jsdom can't show: where table
 * cells actually sit (A2), that blocked images never hit the network (A4), and focus in the
 * external-link dialog (A5). Unit tests cover the rest (registry/hiwar/ui/markdown.test.tsx).
 */
const pages: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];
const allCombos: Combo[] = [...pages, ...pages.map((c) => ({ ...c, theme: 'dark' as const }))];

async function openStory(page: Page, id: string, c: Combo, args = '') {
  await page.goto(storyUrl(`hiwar-markdown--${id}`, c, args));
  // Storybook's first load is heavy; same 15 s allowance as the tokens spec.
  await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
}

/** Records window.open calls instead of opening tabs (no real network in tests). */
async function stubWindowOpen(page: Page) {
  await page.addInitScript(() => {
    const opened: unknown[][] = [];
    Object.assign(window, { __opened: opened });
    window.open = (...args: unknown[]) => {
      opened.push(args);
      return null;
    };
  });
}
const openedUrls = (page: Page) => page.evaluate(() => (window as unknown as { __opened: unknown[][] }).__opened);

for (const c of pages) {
  const strings = createStrings(c.locale);

  test.describe(`Hiwar/Markdown · ${c.locale} · ${c.dir}`, () => {
    test('table: one direction, every cell on the start edge, each cell ordering its own text (A2)', async ({ page }) => {
      await openStory(page, 'table', c);
      const table = page.locator('#storybook-root table');
      await expect(table.locator('td')).toHaveCount(8);
      // The table is Arabic by majority, so RTL whatever the page direction.
      await expect(table).toHaveAttribute('dir', 'rtl');

      const cells = await table.locator('th, td').evaluateAll((els) =>
        els.map((cell) => {
          const box = cell.getBoundingClientRect();
          const all = document.createRange();
          all.selectNodeContents(cell);
          // Visual x of the first and last characters, in reading (logical) order.
          const texts: Text[] = [];
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) if ((walker.currentNode as Text).data.trim()) texts.push(walker.currentNode as Text);
          const xOf = (node: Text, i: number) => {
            const r = document.createRange();
            r.setStart(node, i);
            r.setEnd(node, i + 1);
            return r.getBoundingClientRect().left;
          };
          const first = texts[0]!;
          const last = texts.at(-1)!;
          return {
            text: cell.textContent ?? '',
            dir: cell.getAttribute('dir'),
            startGap: Math.round(box.right - all.getBoundingClientRect().right),
            firstX: xOf(first, first.data.search(/\S/)),
            lastX: xOf(last, last.data.trimEnd().length - 1),
          };
        }),
      );

      expect(cells.filter((cell) => cell.dir !== null)).toEqual([]);
      // Arabic, English and code cells all sit on the same (right) edge of their column.
      const gaps = cells.map((cell) => cell.startGap);
      expect(Math.max(...gaps) - Math.min(...gaps), `start gaps: ${gaps.join(', ')}`).toBeLessThanOrEqual(1);

      const english = cells.find((cell) => cell.text.startsWith('When'))!;
      expect(english.lastX, 'the full stop ends the English sentence, on its right').toBeGreaterThan(english.firstX);
      const latinFirstArabic = cells.find((cell) => cell.text.startsWith('React'))!;
      expect(latinFirstArabic.firstX, '"React" starts the Arabic sentence, on its right').toBeGreaterThan(latinFirstArabic.lastX);
    });

    test('the trial run’s mixed list gets a direction per item while streaming (A1)', async ({ page }) => {
      await openStory(page, 'mixed-list', c, 'streaming:!true');
      const items = page.locator('#storybook-root li');
      await expect(items).toHaveCount(6);
      const directions = await items.evaluateAll((els) => els.map((el) => getComputedStyle(el).direction));
      expect(directions).toEqual(['rtl', 'ltr', 'rtl', 'ltr', 'rtl', 'rtl']);
      await expect(page.locator('#storybook-root [data-streamdown="code-block"]')).toHaveCSS('direction', 'ltr');
    });

    test('code blocks are LTR, header included (D14)', async ({ page }) => {
      await openStory(page, 'arabic-code', c);
      const block = page.locator('#storybook-root [data-streamdown="code-block"]');
      await expect(block).toHaveCSS('direction', 'ltr');
      const language = block.locator('[data-streamdown="code-block-header"] span').first();
      const copy = block.getByRole('button', { name: strings.copyCode });
      await expect(copy).toHaveCount(1);
      const [languageBox, copyBox] = [await language.boundingBox(), await copy.boundingBox()];
      expect(copyBox!.x, 'copy button on the right of the language label').toBeGreaterThan(languageBox!.x);
    });

    test('the copy button puts the code on the clipboard and says so (T2.1)', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await openStory(page, 'arabic-code', c);
      const copy = page.locator('#storybook-root [data-streamdown="code-block"]').getByRole('button', { name: strings.copyCode });
      await expect(copy).toHaveText(strings.copy);

      await copy.click();
      await expect(copy).toHaveText(strings.copied);
      const code = /```\w*\n([\s\S]*?)\n```/.exec(fixtures['ar-code'].reply)![1]!;
      // The code as Streamdown renders it, final newline included; no line numbers (they are CSS).
      // Windows' clipboard stores line breaks as CRLF.
      const pasted = await page.evaluate(() => navigator.clipboard.readText());
      expect(pasted.replaceAll('\r\n', '\n')).toBe(`${code}\n`);
    });

    test('images never load and nothing from the model runs (A4)', async ({ page }) => {
      const requested: string[] = [];
      page.on('request', (request) => {
        if (/example\.com|learn2ux\.com/.test(request.url())) requested.push(request.url());
      });
      const alerts: string[] = [];
      page.on('dialog', (dialog) => {
        alerts.push(dialog.message());
        void dialog.dismiss();
      });

      await openStory(page, 'links-and-images', c);
      const placeholders = page.locator('#storybook-root [data-hiwar="image-blocked"]');
      await expect(placeholders.first()).toContainText(strings.imageBlocked);
      await expect(page.locator('#storybook-root img')).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      expect(requested).toEqual([]);
      expect(alerts).toEqual([]);
    });

    test('external links ask first in a focus-trapping dialog; trusted hosts open directly (A5)', async ({ page }) => {
      await stubWindowOpen(page);
      await openStory(page, 'links-and-images', c);
      const link = page.getByRole('button', { name: 'موقع خارجي' });
      const dialog = page.getByRole('dialog', { name: strings.openExternalLink });

      await link.click();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(strings.externalLinkWarning);
      await expect(dialog).toContainText('https://example.com/article');
      expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations).toEqual([]);

      // Focus stays inside while tabbing past the last button, in both directions.
      for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        expect(await dialog.evaluate((el) => el.contains(document.activeElement)), `focus after ${key}`).toBe(true);
      }

      // Escape closes without opening anything and gives focus back to the link.
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(link).toBeFocused();
      expect(await openedUrls(page)).toEqual([]);

      await link.click();
      await dialog.getByRole('button', { name: strings.openLink }).click();
      await expect(dialog).toBeHidden();
      expect(await openedUrls(page)).toEqual([['https://example.com/article', '_blank', 'noreferrer']]);

      // learn2ux.com is in the story's trustedLinkHosts: no dialog.
      await page.getByRole('button', { name: 'درس موثوق' }).click();
      await expect.poll(() => openedUrls(page)).toHaveLength(2);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect((await openedUrls(page))[1]).toEqual(['https://learn2ux.com/lessons/4', '_blank', 'noreferrer']);
    });

    test('a reply cut mid-stream shows no raw markdown', async ({ page }) => {
      await openStory(page, 'mid-stream', c);
      const rendered = page.locator('#storybook-root section > :not(h3)');
      await expect(rendered).toHaveCount(7);
      // Prose only: code shows its content as typed, by design.
      const prose = await rendered.evaluateAll((nodes) =>
        nodes.map((node) => {
          const copy = node.cloneNode(true) as HTMLElement;
          for (const code of copy.querySelectorAll('code, pre')) code.remove();
          return copy.textContent ?? '';
        }),
      );
      for (const text of prose) expect(text).not.toMatch(/\*\*|\]\(|```|\||\[|#/);
    });
  });
}

for (const c of allCombos) {
  test(`Hiwar/Markdown · code in Hiwar’s colours, on even lines (T2.1) · ${c.locale} · ${c.theme}`, async ({ page }) => {
    await openStory(page, 'arabic-code', c);
    const block = page.locator('#storybook-root [data-streamdown="code-block"]');
    const language = block.locator('[data-streamdown="code-block-header"] span').first();
    const body = block.locator('[data-streamdown="code-block-body"]');
    const code = body.locator('code');
    const secondary = await language.evaluate((el) => getComputedStyle(el).color); // text/secondary
    const codeText = await body.evaluate((el) => getComputedStyle(el).color); // text/code

    // Shiki loads on demand: the first check waits for highlighting.
    await expect(code.locator('span > span', { hasText: '//' }).first(), 'comment').toHaveCSS('color', secondary, { timeout: 15_000 });
    await expect(code.locator('span > span', { hasText: 'setInterval' }).first(), 'code').toHaveCSS('color', codeText);
    const lineNumber = await code.locator(':scope > span').first().evaluate((el) => getComputedStyle(el, '::before').color);
    expect(lineNumber, 'line numbers').toBe(secondary);
    // Arabic pages give text taller lines (globals.css); code keeps its own 13/21 and 12/16.
    await expect(code).toHaveCSS('line-height', '21px');
    await expect(language).toHaveCSS('line-height', '16px');
  });
}

const stories = ['arabic-basic', 'english-basic', 'arabic-code', 'mixed-list', 'table', 'links-and-images', 'mid-stream'];

for (const c of allCombos) {
  test(`Hiwar/Markdown · axe finds no violations in any story · ${c.dir} · ${c.theme}`, async ({ page }) => {
    test.slow(); // seven stories in one test
    const addonAxe = watchAddonAxe(page);
    const violations: string[] = [];
    for (const id of stories) {
      await openStory(page, id, c);
      const results = await new AxeBuilder({ page }).include('#storybook-root').analyze();
      for (const v of results.violations) violations.push(`${id}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    }
    expect(violations).toEqual([]);
    expect(addonAxe(), "Storybook's a11y addon ran its own axe alongside ours").toEqual([]);
  });
}
