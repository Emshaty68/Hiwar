import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { fixtures, type ScenarioId } from '../fixtures';
import { firstSentence } from '../registry/hiwar/core/first-sentence';
import { createStrings } from '../registry/hiwar/core/strings';
import type { Locale } from '../registry/hiwar/core/types';

/**
 * T4.1: editing a message you sent, in the demo, through the real hook and the replay route. The
 * edit drops everything after the message, and a new reply streams. Storybook e2e covers the box on
 * its own (e2e/storybook/user-message.spec.ts).
 */
const REPLY_TIMEOUT = { timeout: 15_000 };
const pages: { locale: Locale; scenario: ScenarioId; pickerLabel: string; edited: string; followUp: string }[] = [
  { locale: 'ar', scenario: 'ar-basic', pickerLabel: 'السيناريو', edited: 'اشرح لي الدالة بمثال', followUp: 'سؤال آخر' },
  { locale: 'en', scenario: 'en-basic', pickerLabel: 'Scenario', edited: 'Explain it with an example', followUp: 'Another question' },
];

function demo(page: Page, locale: Locale) {
  const strings = createStrings(locale);
  const box = page.getByRole('textbox', { name: strings.composerPlaceholder });
  return {
    strings,
    box,
    stop: page.getByRole('button', { name: strings.stop }),
    questions: page.locator('[data-hiwar="message"][data-role="user"]'),
    replies: page.locator('[data-hiwar="message"][data-role="assistant"]'),
    editButtons: page.getByRole('button', { name: strings.edit, exact: true }),
    editor: page.getByRole('group', { name: strings.editMessage }),
    editBox: page.getByRole('textbox', { name: strings.editMessage }),
    /** Send in the box: the Composer has a Send of its own. */
    editSend: page.getByRole('group', { name: strings.editMessage }).getByRole('button', { name: strings.send, exact: true }),
    conversation: page.getByRole('region', { name: strings.conversation }),
    /** Sends `text` from the composer and waits for the reply to end. */
    async ask(text: string, replies: number) {
      await box.fill(text);
      await box.press('Enter');
      await expect(page.locator('[data-hiwar="message"][data-role="assistant"]')).toHaveCount(replies);
      await expect(page.locator('[data-hiwar="message"][data-role="assistant"]').last()).toHaveAttribute(
        'data-status',
        'complete',
        REPLY_TIMEOUT,
      );
    },
  };
}

/** The bodies the page posts to the replay route, newest last. */
function recordRequests(page: Page) {
  const bodies: { messages: { id: string; role: string; parts: { type: string; text?: string }[] }[] }[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/api/chat')) bodies.push(request.postDataJSON());
  });
  return bodies;
}

for (const p of pages) {
  const fixture = fixtures[p.scenario];

  test.describe(`/${p.locale}: ${p.scenario}`, () => {
    test('editing the first question drops what came after it and streams a new reply', async ({ page }) => {
      const bodies = recordRequests(page);
      await page.goto(`/${p.locale}/demo`);
      const d = demo(page, p.locale);
      await expect(page.getByRole('combobox', { name: p.pickerLabel })).toHaveValue(p.scenario);
      await d.ask(fixture.prompt, 1);
      await d.ask(p.followUp, 2);
      await expect(d.questions).toHaveCount(2);
      await expect(d.editButtons).toHaveCount(2);

      await d.editButtons.first().click();
      // In place of the bubble: the text, focused, with Cancel and Send; the other question keeps its Edit.
      await expect(d.editor).toBeVisible();
      await expect(d.editBox).toHaveValue(fixture.prompt);
      await expect(d.editBox).toBeFocused();
      await expect(d.editButtons).toHaveCount(1);
      await expect(d.editSend).toBeDisabled();

      await d.editBox.fill(p.edited);
      await expect(d.editSend).toBeEnabled();
      await d.editBox.press('Enter');

      // Focus stays in the conversation; the box is gone, and so is everything after the question.
      await expect(d.editor).toHaveCount(0);
      await expect(d.conversation).toBeFocused();
      await expect(d.questions).toHaveCount(1);
      await expect(d.questions.first()).toContainText(p.edited);
      await expect(d.questions.first()).not.toContainText(fixture.prompt);
      await expect(d.replies).toHaveCount(1);
      // While the new reply streams there is no Edit, and Stop is on offer.
      await expect(d.replies.first()).toHaveAttribute('data-status', 'streaming');
      await expect(d.editButtons).toHaveCount(0);
      await expect(d.stop).toBeVisible();

      await expect(d.replies.first()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      await expect(d.editButtons).toHaveCount(1);
      await expect(page.locator('[data-hiwar="announcer"]')).toHaveText(
        `${d.strings.replyFinished}: ${firstSentence(fixture.reply, p.locale)}`,
      );

      // What the server was sent: the one edited message, none of the later ones.
      const sent = bodies.at(-1)!;
      expect(sent.messages).toHaveLength(1);
      expect(sent.messages[0]!.role).toBe('user');
      expect(sent.messages[0]!.parts.map((part) => part.text)).toEqual([p.edited]);
    });

    test('Escape and Cancel leave the conversation as it was, and the box starts over next time', async ({ page }) => {
      await page.goto(`/${p.locale}/demo`);
      const d = demo(page, p.locale);
      await d.ask(fixture.prompt, 1);

      await d.editButtons.click();
      await d.editBox.fill(p.edited);
      await d.editBox.press('Escape');
      await expect(d.editor).toHaveCount(0);
      await expect(d.editButtons).toBeFocused();
      await expect(d.questions.first()).toContainText(fixture.prompt);
      await expect(d.replies).toHaveCount(1);

      await d.editButtons.click();
      await expect(d.editBox).toHaveValue(fixture.prompt);
      await d.editor.getByRole('button', { name: d.strings.cancel, exact: true }).click();
      await expect(d.editor).toHaveCount(0);
      await expect(d.editButtons).toBeFocused();
    });

    test('a question whose reply was stopped can be edited: the new reply is not "stopped"', async ({ page }) => {
      await page.goto(`/${p.locale}/demo`);
      const d = demo(page, p.locale);
      await d.box.press('Enter');
      await expect(d.replies.first()).toContainText(firstSentence(fixture.reply, p.locale));
      await d.stop.click();
      await expect(d.replies.first()).toHaveAttribute('data-status', 'stopped');

      await d.editButtons.click();
      await d.editBox.fill(p.edited);
      await d.editBox.press('Enter');
      await expect(d.replies).toHaveCount(1);
      await expect(d.replies.first()).not.toHaveAttribute('data-status', 'stopped');
      await expect(d.replies.first()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
    });

    test('the open box has no accessibility violations', async ({ page }) => {
      await page.goto(`/${p.locale}/demo`);
      const d = demo(page, p.locale);
      await d.ask(fixture.prompt, 1);
      await d.editButtons.click();
      await d.editBox.fill(`${p.edited}\n${p.edited}`);
      const violations = (await new AxeBuilder({ page }).analyze()).violations.map(
        (v) => `${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      );
      expect(violations).toEqual([]);
    });
  });
}
