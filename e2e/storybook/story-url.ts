import type { Page } from '@playwright/test';

/** The Storybook toolbar globals the specs set: language, direction and theme. */
export type Combo = { locale: 'ar' | 'en'; dir: 'rtl' | 'ltr'; theme: 'light' | 'dark' };

/**
 * The preview URL of a story, with the toolbar globals set and Storybook's own axe run off.
 *
 * The a11y addon runs axe after every story renders, on the same `window.axe` that
 * @axe-core/playwright uses. When the two overlap, ours fails with "Axe is already running"
 * (CI run #22 on main). `a11y.manual` turns off only the automatic run: the addon's panel
 * still checks stories on demand in the Storybook UI.
 */
export function storyUrl(id: string, c: Combo, args = ''): string {
  const query = args ? `&args=${args}` : '';
  return `/iframe.html?id=${id}&viewMode=story${query}&globals=locale:${c.locale};dir:${c.dir};theme:${c.theme};a11y.manual:!true`;
}

/**
 * Records every load of the a11y addon's axe chunk, which it fetches only when it runs.
 * Call before the first `page.goto`; the list should stay empty (see `storyUrl`).
 */
export function watchAddonAxe(page: Page): () => string[] {
  const loads: string[] = [];
  page.on('request', (request) => {
    if (/\/assets\/axe-[\w-]*\.js$/.test(request.url())) loads.push(request.url());
  });
  return () => loads;
}
