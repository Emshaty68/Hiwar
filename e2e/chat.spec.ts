import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { fixtures, type ScenarioId } from '../fixtures';
import { fold } from '../fixtures/fold';
import { toHiwar } from '../registry/hiwar/adapters/ai-sdk/to-hiwar';
import { copyText } from '../registry/hiwar/core/copy-text';
import { firstSentence } from '../registry/hiwar/core/first-sentence';
import { createStrings } from '../registry/hiwar/core/strings';
import type { Locale } from '../registry/hiwar/core/types';
import { scrollUpByWheel } from './scroll';

/**
 * T1.7: the demo page against the real replay route, in the production build. Replies stream at
 * the demo's pace (80 ms a chunk, about 4 s a reply), so there is time to press Stop or scroll
 * while one streams. Storybook e2e covers the components on their own (e2e/storybook/).
 */
const pages: {
  locale: Locale;
  scenario: ScenarioId;
  pickerLabel: string;
  firstSentence: string;
  lastLine: string;
  followUp: string;
}[] = [
  {
    locale: 'ar',
    scenario: 'ar-basic',
    pickerLabel: 'السيناريو',
    firstSentence: 'دالة التنظيف هي الدالة التي تُرجعها من useEffect.',
    lastLine: 'عند إزالة مستمعي الأحداث (event listeners).',
    followUp: 'سؤال آخر',
  },
  {
    locale: 'en',
    scenario: 'en-basic',
    pickerLabel: 'Scenario',
    firstSentence: 'A cleanup function is the function you return from useEffect.',
    lastLine: 'In Arabic it is often called دالة التنظيف.',
    followUp: 'Another question',
  },
];

/** A reply takes about 4 s; allow for a slow CI machine. */
const REPLY_TIMEOUT = { timeout: 15_000 };

function demo(page: Page, locale: Locale) {
  const strings = createStrings(locale);
  return {
    strings,
    box: page.getByRole('textbox', { name: strings.composerPlaceholder }),
    send: page.getByRole('button', { name: strings.send }),
    stop: page.getByRole('button', { name: strings.stop }),
    replies: page.locator('[data-hiwar="message"][data-role="assistant"]'),
    conversation: page.getByRole('region', { name: strings.conversation }),
    announcer: page.locator('[data-hiwar="announcer"]'),
  };
}

const distanceFromBottom = (scroller: Locator) =>
  scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);

for (const p of pages) {
  test(`/${p.locale}: Enter sends the scenario's question; the reply streams, then completes`, async ({ page }) => {
    await page.goto(`/${p.locale}/demo`);
    const d = demo(page, p.locale);
    const fixture = fixtures[p.scenario];
    await expect(page.getByRole('combobox', { name: p.pickerLabel })).toHaveValue(p.scenario);
    await expect(d.box).toHaveValue(fixture.prompt);

    await d.box.press('Enter');
    await expect(page.locator('[data-hiwar="message"][data-role="user"]')).toContainText(fixture.prompt);
    await expect(d.box).toHaveValue('');
    await expect(d.stop).toBeVisible();
    // Streams: the first sentence is in while the rest isn't yet.
    await expect(d.replies).toContainText(p.firstSentence);
    await expect(d.replies).toHaveAttribute('data-status', 'streaming');
    await expect(d.replies).not.toContainText(p.lastLine);

    await expect(d.replies).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
    await expect(d.replies).toContainText(p.lastLine);
    await expect(d.announcer).toHaveText(`${d.strings.replyFinished}: ${p.firstSentence}`);
    await expect(d.send).toBeVisible();
  });

  test(`/${p.locale}: Stop mid-stream leaves the reply "stopped"; the next reply still completes`, async ({ page }) => {
    await page.goto(`/${p.locale}/demo`);
    const d = demo(page, p.locale);
    await d.box.press('Enter');
    const first = d.replies.first();
    // The first sentence takes about a second, well past Stop's 400 ms double-click guard (T1.6).
    await expect(first).toContainText(p.firstSentence);
    await d.stop.click();

    await expect(first).toHaveAttribute('data-status', 'stopped');
    await expect(first.getByText(d.strings.stopped)).toBeVisible();
    await expect(first).not.toContainText(p.lastLine);
    await expect(d.send).toBeVisible();

    // Every reply has its own message id (carried over from T1.3), so this one isn't "stopped" too.
    await d.box.fill(p.followUp);
    await d.box.press('Enter');
    await expect(d.replies.nth(1)).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
    await expect(first).toHaveAttribute('data-status', 'stopped');
    await expect(d.replies.getByText(d.strings.stopped)).toHaveCount(1);
  });

  test(`/${p.locale}: axe finds no violations, before and after a reply`, async ({ page }) => {
    await page.goto(`/${p.locale}/demo`);
    const d = demo(page, p.locale);
    const violations: string[] = [];
    const check = async (label: string) => {
      const results = await new AxeBuilder({ page }).analyze();
      for (const v of results.violations) violations.push(`${label}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    };

    await check('empty');
    await d.box.press('Enter');
    await expect(d.replies).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
    await check('after a reply');
    expect(violations).toEqual([]);
  });
}

test('/ar: a failed reply stays failed; Retry, under the latest reply only, gets the whole reply', async ({ page }) => {
  await page.goto('/ar/demo');
  const d = demo(page, 'ar');
  const { prompt, reply, retry } = fixtures['ar-error'];
  await page.getByRole('combobox', { name: 'السيناريو' }).selectOption('ar-error');
  await expect(d.box).toHaveValue(prompt);
  await d.box.press('Enter');
  const first = d.replies.first();
  await expect(first).toHaveAttribute('data-status', 'error', REPLY_TIMEOUT);
  await expect(first).toContainText(reply);
  await expect(first.getByText(d.strings.errorGeneric)).toBeVisible();

  // A new question fails too (only a retry succeeds); the first reply stays failed, without Retry.
  await d.box.fill(prompt);
  await d.box.press('Enter');
  const second = d.replies.nth(1);
  await expect(second).toHaveAttribute('data-status', 'error', REPLY_TIMEOUT);
  await expect(first).toHaveAttribute('data-status', 'error');
  await expect(first.getByRole('button', { name: d.strings.copy, exact: true })).toBeVisible();
  await expect(first.getByRole('button', { name: d.strings.retry })).toHaveCount(0);

  await second.getByRole('button', { name: d.strings.retry }).click();
  // The button went away with the failed reply; focus stays in the conversation.
  await expect(d.conversation).toBeFocused();
  await expect(d.replies.nth(1)).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
  await expect(d.replies.nth(1)).toContainText('مكوّن بداخله تحميل بياناته أو شيفرته.');
  await expect(d.replies.nth(1).getByText(d.strings.errorGeneric)).toHaveCount(0);
  await expect(d.replies).toHaveCount(2);
  await expect(first).toHaveAttribute('data-status', 'error');
  await expect(d.announcer).toHaveText(`${d.strings.replyFinished}: ${firstSentence(retry!.reply, 'ar')}`);
});

test('/en: Retry after Stop gets the whole reply, in place of the stopped one', async ({ page }) => {
  await page.goto('/en/demo');
  const d = demo(page, 'en');
  const { firstSentence: opening, lastLine } = pages[1]!;
  await d.box.press('Enter');
  await expect(d.replies.first()).toContainText(opening);
  await d.stop.click();
  await expect(d.replies.first()).toHaveAttribute('data-status', 'stopped');

  await d.replies.first().getByRole('button', { name: d.strings.retry }).click();
  await expect(d.replies.first()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
  await expect(d.replies).toHaveCount(1);
  await expect(d.replies.first()).toContainText(lastLine);
  await expect(d.replies.getByText(d.strings.stopped)).toHaveCount(0);
});

test.describe('the clipboard', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('/ar: Copy puts the reply’s markdown on the clipboard, its sources listed at the end', async ({ page }) => {
    await page.goto('/ar/demo');
    const d = demo(page, 'ar');
    await page.getByRole('combobox', { name: 'السيناريو' }).selectOption('ar-citations');
    await d.box.press('Enter');
    await expect(d.replies).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);

    await d.replies.getByRole('button', { name: d.strings.copy, exact: true }).click();
    await expect(d.replies.getByRole('status')).toHaveText(d.strings.copied);
    const [message] = toHiwar([await fold(fixtures['ar-citations'].chunks)], { status: 'ready' });
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    // Windows' clipboard hands text back with CRLF line ends.
    expect(copied.replaceAll('\r\n', '\n')).toBe(copyText(message!.parts, d.strings));
  });
});

test.describe('a short window', () => {
  // A finished turn already overflows the thread, so it can scroll as soon as the next reply starts.
  test.use({ viewport: { width: 1280, height: 600 } });

  test('/ar: scrolling up while a reply streams stops the thread from following it', async ({ page }) => {
    await page.goto('/ar/demo');
    const d = demo(page, 'ar');
    const jump = page.getByRole('button', { name: d.strings.jumpToLatest });
    await d.box.press('Enter');
    await expect(d.replies.first()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);

    await d.box.fill('سؤال آخر');
    await d.box.press('Enter');
    const live = d.replies.nth(1);
    await expect(live).toHaveAttribute('data-status', 'streaming');
    const heightWhenScrolled = await d.conversation.evaluate((el) => el.scrollHeight);
    await scrollUpByWheel(page, d.conversation, 400);
    await expect(jump).toBeVisible();

    await expect(live).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
    // The reply kept growing below, and the thread stayed up where the user scrolled to.
    expect(await d.conversation.evaluate((el) => el.scrollHeight)).toBeGreaterThan(heightWhenScrolled + 100);
    expect(await distanceFromBottom(d.conversation)).toBeGreaterThan(150);
    await expect(jump).toBeVisible();
  });
});

test('/en: picking another scenario stops the reply and starts a new conversation with its question', async ({ page }) => {
  const aborted: string[] = [];
  page.on('requestfailed', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/chat') aborted.push(url.searchParams.get('scenario') ?? '');
  });
  await page.goto('/en/demo');
  const d = demo(page, 'en');
  await d.box.press('Enter');
  await expect(d.replies).toHaveAttribute('data-status', 'streaming');

  await page.getByRole('combobox', { name: 'Scenario' }).selectOption('ar-code');
  await expect(page.locator('[data-hiwar="message"]')).toHaveCount(0);
  await expect.poll(() => aborted).toEqual(['en-basic']);
  await expect(d.box).toHaveValue(fixtures['ar-code'].prompt);
  await expect(d.box).toHaveAttribute('dir', 'rtl');

  await d.box.press('Enter');
  await expect(d.replies).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
  // An Arabic reply in the English page: its prose runs right-to-left, its code left-to-right.
  await expect(d.replies.getByText('إليك مثالًا يوقف المؤقت عند إزالة المكوّن:')).toHaveCSS('direction', 'rtl');
  await expect(d.replies.locator('[data-streamdown="code-block"]')).toHaveCSS('direction', 'ltr');
});

test('the language link opens the other language of the demo in a new tab', async ({ page }) => {
  const follow = async (from: typeof page, name: string) => {
    const [tab] = await Promise.all([from.waitForEvent('popup'), from.getByRole('link', { name }).click()]);
    return tab;
  };
  await page.goto('/ar/demo');
  const english = await follow(page, 'English');
  await expect(english).toHaveURL(/\/en\/demo$/);
  await expect(english.locator('html')).toHaveAttribute('lang', 'en');
  await expect(english.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(english.getByRole('heading', { level: 1 })).toHaveText('Hiwar');
  await expect(page).toHaveURL(/\/ar\/demo$/);

  const arabic = await follow(english, 'العربية');
  await expect(arabic).toHaveURL(/\/ar\/demo$/);
  await expect(arabic.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(arabic.locator('html')).toHaveAttribute('dir', 'rtl');
});
