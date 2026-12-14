import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * The website around the demo (R3, D19): the home page in Arabic and English, the English docs,
 * and the way between them and the demo. axe runs on every page in light and dark.
 */

const docsPages = [
  ['/en/docs', 'Getting started'],
  ['/en/docs/direction', 'Direction and languages'],
  ['/en/docs/ai-sdk', 'AI SDK and other backends'],
  ['/en/docs/components/thread', 'Thread'],
  ['/en/docs/components/composer', 'Composer'],
  ['/en/docs/components/hiwar-provider', 'HiwarProvider'],
  ['/en/docs/components/message', 'Message'],
  ['/en/docs/components/markdown', 'Markdown'],
] as const;

const violationsOf = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

test.describe('home page', () => {
  test('Arabic: right to left, with the way into the demo and the docs', async ({ page }) => {
    await page.goto('/ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('حوار');
    await expect(page.getByRole('link', { name: 'جرّب العرض التوضيحي' })).toHaveAttribute('href', '/ar/demo');
    await expect(page.getByRole('link', { name: 'ابدأ (بالإنجليزية)' })).toHaveAttribute('href', '/en/docs');
    await expect(page.getByRole('navigation', { name: 'الموقع' }).getByRole('link', { name: 'English' })).toHaveAttribute('href', '/en');
  });

  test('English: left to right; the install command and the license are there', async ({ page }) => {
    await page.goto('/en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hiwar');
    await expect(page.getByText('npx shadcn@latest add @hiwar/thread @hiwar/composer @hiwar/ai-sdk-adapter')).toBeVisible();
    await expect(page.getByText(/^MIT licensed · v\d+\.\d+\.\d+$/)).toBeVisible();
  });

  test('the previews are the kit itself: an Arabic reply right to left with its sources, an English approval request', async ({ page }) => {
    await page.goto('/en');
    const [arabic, english] = [page.locator('figure').nth(0), page.locator('figure').nth(1)];
    const arabicReply = arabic.locator('[data-hiwar="message"][data-role="assistant"]');
    await expect(arabicReply).toHaveCSS('direction', 'rtl');
    await expect(arabicReply.getByRole('button', { name: /المصدر 1/ }).first()).toBeVisible();
    await expect(english.locator('[data-hiwar="message"][data-role="assistant"]')).toHaveCSS('direction', 'ltr');
    // No handlers on the home page, so the request shows what is asked and nothing to press.
    await expect(english.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  });

  test('the demo leads back home through its title', async ({ page }) => {
    await page.goto('/en/demo');
    const [home] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('heading', { level: 1 }).getByRole('link', { name: 'Hiwar' }).click(),
    ]);
    await expect(home).toHaveURL(/\/en$/);
    await expect(page).toHaveURL(/\/en\/demo$/);
  });
});

test.describe('docs', () => {
  for (const [path, title] of docsPages) {
    test(`${path} has its title and marks itself in the sidebar`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.getByRole('navigation', { name: 'Docs' }).getByRole('link', { name: title, exact: true })).toHaveAttribute('aria-current', 'page');
    });
  }

  test('an Arabic docs address goes to the English page (docs are English for now)', async ({ page }) => {
    await page.goto('/ar/docs/components/composer');
    await expect(page).toHaveURL(/\/en\/docs\/components\/composer$/);
  });

  test('an unknown component is a 404', async ({ page }) => {
    const response = await page.goto('/en/docs/components/nothing');
    expect(response?.status()).toBe(404);
  });

  test('code is left to right inside the page', async ({ page }) => {
    await page.goto('/en/docs');
    await expect(page.locator('pre').first()).toHaveAttribute('dir', 'ltr');
  });
});

test.describe('links', () => {
  test('every link on the site opens in a new tab', async ({ page }) => {
    for (const path of ['/ar', '/en', '/ar/demo', '/en/demo', ...docsPages.map(([docsPath]) => docsPath)]) {
      await page.goto(path);
      await expect(page.locator('a[href]').first()).toBeVisible();
      await expect(page.locator('a[href]:not([target="_blank"][rel~="noreferrer"])'), path).toHaveCount(0);
    }
  });
});

test.describe('theme', () => {
  test.use({ colorScheme: 'dark' });
  const dark = /\bdark\b/;

  test('does not change with the language, the page or a refresh; a choice reaches every tab', async ({ page }) => {
    await page.goto('/ar');
    await expect(page.locator('html')).toHaveClass(dark);
    const [english] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('navigation', { name: 'الموقع' }).getByRole('link', { name: 'English' }).click(),
    ]);
    await expect(english.locator('html')).toHaveClass(dark);
    await english.reload();
    await expect(english.locator('html')).toHaveClass(dark);

    await english.getByRole('button', { name: 'Dark theme' }).click();
    await expect(english.locator('html')).not.toHaveClass(dark);
    // The first tab hears of it without a refresh.
    await expect(page.locator('html')).not.toHaveClass(dark);
    for (const path of ['/ar', '/en/docs', '/en/demo', '/ar/demo']) {
      await page.goto(path);
      await expect(page.locator('html'), path).not.toHaveClass(dark);
    }
  });

  test('stays when the language changes without a page load', async ({ page }) => {
    await page.goto('/ar');
    await page.getByRole('button', { name: 'الوضع الداكن' }).click();
    await page.getByRole('button', { name: 'الوضع الداكن' }).click();
    // Links open new tabs, so ask Next's router: the layout remounts <html>, which is what lost the theme.
    await page.evaluate(() => (window as unknown as { next: { router: { push(href: string): void } } }).next.router.push('/en'));
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveClass(dark);
  });
});

test.describe('axe', () => {
  const pages = ['/ar', '/en', ...docsPages.map(([path]) => path)];
  for (const scheme of ['light', 'dark'] as const) {
    test(`no violations on the home pages and every docs page, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const path of pages) {
        await page.goto(path);
        await expect(page.locator('html')).toHaveClass(scheme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
        expect(await violationsOf(page), path).toEqual([]);
      }
    });
  }
});
