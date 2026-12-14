import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { fixtures } from '../fixtures';
import { createStrings } from '../registry/hiwar/core/strings';
import type { Locale } from '../registry/hiwar/core/types';

/**
 * T3.1: the tool-call fixtures in the demo, through the real replay route. The call arrives as
 * parts between the two texts and draws as a card: finished and closed, or failed and open with
 * its error. Storybook e2e covers the card on its own (e2e/storybook/tool-call-card.spec.ts).
 *
 * The Running state is not asserted here: in the demo it lasts about one chunk (80 ms), which a
 * test can't catch without flaking. The Storybook specs draw it.
 */
const REPLY_TIMEOUT = { timeout: 15_000 };
const pickerLabel = { ar: 'السيناريو', en: 'Scenario' } as const;

async function ask(page: Page, locale: Locale, scenario: 'ar-tool' | 'en-tool-error') {
  const strings = createStrings(locale);
  await page.goto(`/${locale}/demo`);
  await page.getByRole('combobox', { name: pickerLabel[locale] }).selectOption(scenario);
  const box = page.getByRole('textbox', { name: strings.composerPlaceholder });
  await expect(box).toHaveValue(fixtures[scenario].prompt);
  await box.press('Enter');
  const reply = page.locator('[data-hiwar="message"][data-role="assistant"]');
  return {
    strings,
    reply,
    card: reply.locator('[data-hiwar="tool-call"]'),
    conversation: page.getByRole('region', { name: strings.conversation }),
  };
}

const violationsOf = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

test('/ar: ar-tool draws the call between its two texts, finished and closed; the keyboard opens it', async ({ page }) => {
  const { strings, reply, card } = await ask(page, 'ar', 'ar-tool');
  await expect(reply).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);

  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('data-state', 'done');
  const header = card.getByRole('button', { name: /searchLessons/ });
  await expect(header).toContainText(strings.toolDone);
  await expect(header).toHaveAttribute('aria-expanded', 'false');
  await expect(card.locator('pre')).toHaveCount(0);

  // The order it came in: the text before, the call, the text after.
  const [before] = fixtures['ar-tool'].reply.split('\n\n');
  const [first, call, last] = await Promise.all([
    reply.getByText(before!).boundingBox(),
    card.boundingBox(),
    reply.getByText(/وجدت درسين/).boundingBox(),
  ]);
  expect(first!.y).toBeLessThan(call!.y);
  expect(call!.y).toBeLessThan(last!.y);

  await header.focus();
  await page.keyboard.press('Enter');
  await expect(header).toHaveAttribute('aria-expanded', 'true');
  await expect(card.getByText(strings.toolInput, { exact: true })).toBeVisible();
  await expect(card.getByText(strings.toolOutput, { exact: true })).toBeVisible();
  const [input, output] = await card.locator('pre').all();
  await expect(input!).toContainText('"query": "دالة التنظيف في useEffect"');
  await expect(output!).toContainText('"title": "الدرس 4: التأثيرات الجانبية"');
  // Code stays LTR on an RTL page.
  await expect(input!).toHaveCSS('direction', 'ltr');
  await expect(output!).toHaveCSS('direction', 'ltr');
  expect(await violationsOf(page)).toEqual([]);

  await page.keyboard.press('Space');
  await expect(header).toHaveAttribute('aria-expanded', 'false');
  await expect(card.locator('pre')).toHaveCount(0);
  await expect(header).toBeFocused();
});

test('/en: en-tool-error ends with a failed call, open, with its error; Retry asks for the whole reply again', async ({ page }) => {
  const { strings, reply, card, conversation } = await ask(page, 'en', 'en-tool-error');
  // The call failed, not the reply: it finishes normally, with its second text.
  await expect(reply).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
  await expect(reply).toContainText("I couldn't reach the status service");
  await expect(reply.getByText(strings.errorGeneric)).toHaveCount(0);

  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('data-state', 'error');
  await expect(card.getByRole('button', { name: /getDeploymentStatus/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(card.getByRole('button', { name: /getDeploymentStatus/ })).toContainText(strings.toolFailed);
  await expect(card.locator('pre')).toHaveText(['{\n  "environment": "production"\n}']);
  await expect(card.getByText('Status service timed out after 10 s')).toBeVisible();
  // Retry is on the card, and under the reply: the reply is the latest and has ended.
  await expect(reply.getByRole('button', { name: strings.retry })).toHaveCount(2);
  expect(await violationsOf(page)).toEqual([]);

  await card.getByRole('button', { name: strings.retry }).click();
  // The button goes away with the card; focus stays in the conversation (T2.4).
  await expect(conversation).toBeFocused();
  await expect(reply).toHaveAttribute('data-status', 'streaming', REPLY_TIMEOUT);
  await expect(reply).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
  // The reply was replaced, not added to, and it fails the same call again.
  await expect(reply).toHaveCount(1);
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('data-state', 'error');
  await expect(card.getByText('Status service timed out after 10 s')).toBeVisible();
});
