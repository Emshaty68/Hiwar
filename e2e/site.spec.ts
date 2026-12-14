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
    await page.getByRole('heading', { level: 1 }).getByRole('link', { name: 'Hiwar' }).click();
    await expect(page).toHaveURL(/\/en$/);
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
  test('only links that leave the site open in a new tab', async ({ page }) => {
    let external = 0;
    for (const path of ['/ar', '/en', '/ar/demo', '/en/demo', ...docsPages.map(([docsPath]) => docsPath)]) {
      await page.goto(path);
      await expect(page.locator('a[href]').first()).toBeVisible();
      const links = await page.locator('a[href]').evaluateAll((anchors) =>
        (anchors as HTMLAnchorElement[]).map((a) => ({ href: a.getAttribute('href')!, external: a.origin !== location.origin, target: a.target, rel: a.rel })),
      );
      for (const link of links) {
        if (link.external) external += 1;
        expect([link.target, link.rel], `${path} ${link.href}`).toEqual(link.external ? ['_blank', 'noopener noreferrer'] : ['', '']);
      }
    }
    expect(external).toBeGreaterThan(0);
  });

  test('GitHub opens a new tab; Storybook, on this site, does not', async ({ page, context }) => {
    await context.route('https://github.com/**', (route) => route.fulfill({ body: 'GitHub', contentType: 'text/html' }));
    await page.goto('/en');
    const nav = page.getByRole('navigation', { name: 'Site' });
    const [github] = await Promise.all([page.waitForEvent('popup'), nav.getByRole('link', { name: 'GitHub' }).click()]);
    await expect(github).toHaveURL(/^https:\/\/github\.com\//);
    await expect(page).toHaveURL(/\/en$/);
    await expect(nav.getByRole('link', { name: 'Storybook' })).not.toHaveAttribute('target');
  });
});

test.describe('theme', () => {
  const dark = /\bdark\b/;
  const notDark = /^(?!.*\bdark\b)/;

  for (const [os, chosen] of [['dark', null], ['light', 'dark'], ['dark', 'light']] as const) {
    test(`OS ${os}, chosen ${chosen ?? 'nothing'}: the theme stays through languages, pages, history and refreshes`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: os });
      await page.goto('/ar');
      if (chosen) await page.getByRole('button', { name: 'الوضع الداكن' }).click();
      const expected = (chosen ?? os) === 'dark' ? dark : notDark;
      const html = page.locator('html');
      const nav = page.getByRole('navigation');
      // A second tab would lose this mark, and so would a full page load.
      await page.evaluate(() => Object.assign(window, { sameDocument: true }));
      const stillHere = () => page.evaluate(() => 'sameDocument' in window);

      for (const [name, url] of [['English', /\/en$/], ['العربية', /\/ar$/], ['English', /\/en$/]] as const) {
        await nav.getByRole('link', { name }).click();
        await expect(page).toHaveURL(url);
        await expect(html).toHaveClass(expected);
        expect(await stillHere()).toBe(true);
      }
      await page.goBack();
      await expect(page).toHaveURL(/\/ar$/);
      await expect(html).toHaveClass(expected);
      await page.reload();
      await expect(html).toHaveClass(expected);
      await nav.getByRole('link', { name: 'English' }).click();
      await expect(page).toHaveURL(/\/en$/);
      await page.reload();
      await expect(html).toHaveClass(expected);

      // The demo has its own header and language link.
      await page.goto('/ar/demo');
      await page.getByRole('link', { name: 'English' }).click();
      await expect(page).toHaveURL(/\/en\/demo$/);
      await expect(html).toHaveClass(expected);
      await page.getByRole('link', { name: 'العربية' }).click();
      await expect(page).toHaveURL(/\/ar\/demo$/);
      await expect(html).toHaveClass(expected);
    });
  }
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
