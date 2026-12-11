import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T2.3: citations in a real browser, for what jsdom can't show: where the preview sits next to
 * its marker, that the pointer can move onto it (WCAG 1.4.13), Tab order through a preview that
 * is portalled to the end of the page, touch, and axe with a preview open. Unit tests cover the
 * rest (registry/hiwar/ui/citation.test.tsx).
 */
const pages: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];
const allCombos: Combo[] = [...pages, ...pages.map((c) => ({ ...c, theme: 'dark' as const }))];

/** Each language with a reply in it: the ar-citations reply, or the same sources cited in English. */
const replyStory = (c: Combo) => (c.locale === 'ar' ? 'in-a-reply' : 'in-an-english-reply');

async function openStory(page: Page, id: string, c: Combo) {
  await page.goto(storyUrl(`hiwar-citation--${id}`, c));
  // Storybook's first load is heavy; same 15 s allowance as the other specs.
  await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
  // Storybook's web fonts swap in late, with no fallback of matching size, so text moves when they
  // arrive: on Linux CI by tens of pixels. A marker that moves from under a resting pointer gets
  // pointerleave, and its preview closes or never opens (CI run #43). Lay out first, which starts
  // the loads of the fonts in use; `document.fonts.ready` waits only for loads already started.
  await page.evaluate(async () => {
    document.body.getBoundingClientRect();
    await document.fonts.ready;
  });
}

const markers = (page: Page) => page.locator('#storybook-root [data-hiwar="citation"]');
const firstPreview = (page: Page) => page.getByRole('dialog', { name: 'useEffect – React' });

for (const c of pages) {
  const strings = createStrings(c.locale);

  test.describe(`Hiwar/Citation · ${c.locale} · ${c.dir}`, () => {
    test('hover opens the preview under its marker, on the start side', async ({ page }) => {
      await openStory(page, replyStory(c), c);
      const marker = markers(page).first();
      await expect(marker).toHaveAccessibleName(strings.source(1));
      await marker.hover();
      const preview = firstPreview(page);
      await expect(preview).toBeVisible();
      await expect(marker).toHaveAttribute('aria-expanded', 'true');

      const m = (await marker.boundingBox())!;
      const p = (await preview.boundingBox())!;
      expect(p.y - (m.y + m.height), 'gap under the marker').toBeCloseTo(8, 0);
      // align="start" in the UI's direction: the preview's start edge lines up with the marker's.
      if (c.dir === 'rtl') expect(p.x + p.width).toBeCloseTo(m.x + m.width, 0);
      else expect(p.x).toBeCloseTo(m.x, 0);
      expect(p.width, 'Figma width').toBeCloseTo(340, 0);
    });

    test('the pointer can move onto the preview, and it closes once the pointer leaves both', async ({ page }) => {
      await openStory(page, replyStory(c), c);
      await markers(page).first().hover();
      const preview = firstPreview(page);
      await expect(preview).toBeVisible();

      await preview.hover();
      await page.waitForTimeout(500); // well past the 200 ms close delay
      await expect(preview).toBeVisible();

      await page.mouse.move(1, 1);
      await expect(preview).toBeHidden();
    });

    test('Escape closes a hovered preview, without moving the pointer', async ({ page }) => {
      await openStory(page, replyStory(c), c);
      await markers(page).first().hover();
      await expect(firstPreview(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(firstPreview(page)).toBeHidden();
    });

    test('keyboard: focus opens it, Enter moves into it, Tab goes on to the next marker, Escape closes', async ({ page }) => {
      await openStory(page, replyStory(c), c);
      const [first, second] = [markers(page).nth(0), markers(page).nth(1)];
      await first.focus();
      const preview = firstPreview(page);
      await expect(preview).toBeVisible();
      await expect(first).toBeFocused();

      await page.keyboard.press('Enter');
      const link = preview.getByRole('link', { name: strings.openSource });
      await expect(link).toBeFocused();
      await expect(link).toHaveAttribute('href', 'https://react.dev/reference/react/useEffect');
      await expect(link).toHaveAttribute('target', '_blank');

      await page.keyboard.press('Shift+Tab');
      await expect(first).toBeFocused();
      await expect(preview).toBeVisible();

      await page.keyboard.press('Enter');
      await expect(link).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(second).toBeFocused();
      // The first preview closed; the second marker's opened.
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await expect(second).toHaveAttribute('aria-expanded', 'true');

      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(second).toBeFocused();
    });

    test('the sources chip lists the sources, each opening in a new tab', async ({ page }) => {
      await openStory(page, replyStory(c), c);
      const chip = page.getByRole('button', { name: strings.sources(2) });
      await expect(chip).toHaveAttribute('aria-expanded', 'false');
      await chip.click();
      const links = page.getByRole('list').getByRole('link');
      await expect(links).toHaveText(['useEffect – React', 'الدرس 4: التأثيرات الجانبية']);
      for (const link of await links.all()) {
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      }
    });
  });
}

test.describe('Hiwar/Citation · touch', () => {
  test.use({ hasTouch: true });

  test('a tap opens the preview with focus on its link; a tap outside closes it', async ({ page }) => {
    const c = pages[0]!;
    await openStory(page, replyStory(c), c);
    await markers(page).first().tap();
    const preview = firstPreview(page);
    await expect(preview.getByRole('link', { name: createStrings('ar').openSource })).toBeFocused();

    await page.touchscreen.tap(5, 5);
    await expect(preview).toBeHidden();
  });
});

for (const c of allCombos) {
  test(`Hiwar/Citation · axe finds no violations, preview and source list open · ${c.dir} · ${c.theme}`, async ({ page }) => {
    const addonAxe = watchAddonAxe(page);
    const strings = createStrings(c.locale);
    const violations: string[] = [];
    const check = async (label: string) => {
      const results = await new AxeBuilder({ page }).include('#storybook-root').include('[role="dialog"]').analyze();
      for (const v of results.violations) violations.push(`${label}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    };

    await openStory(page, replyStory(c), c);
    await markers(page).first().focus();
    await expect(firstPreview(page)).toBeVisible();
    await check('preview');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: strings.sources(2) }).click();
    await expect(page.getByRole('list')).toBeVisible();
    await check('source list');
    await openStory(page, 'previews', c);
    await check('previews');
    expect(violations).toEqual([]);
    expect(addonAxe()).toEqual([]);
  });
}
