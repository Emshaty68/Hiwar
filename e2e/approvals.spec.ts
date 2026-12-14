import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { fixtures } from '../fixtures';
import { firstSentence } from '../registry/hiwar/core/first-sentence';
import { createStrings } from '../registry/hiwar/core/strings';
import type { Locale } from '../registry/hiwar/core/types';

/**
 * T3.2: a request for approval in the demo, through the real hook and the replay route. The reply
 * stops at a call that waits for a yes; Approve or Reject answers it, the card locks, and the same
 * reply goes on with what the fixture says should follow. Storybook e2e covers the card on its own
 * (e2e/storybook/approval-card.spec.ts).
 *
 * The call running after an approval lasts about one chunk (80 ms) in the demo, which a test can't
 * catch without flaking: the tests that look at it hold the second request until they have looked.
 */
const REPLY_TIMEOUT = { timeout: 15_000 };
const pickerLabel = { ar: 'السيناريو', en: 'Scenario' } as const;
type Scenario = 'ar-approval' | 'en-approval';
const locales: Record<Scenario, Locale> = { 'ar-approval': 'ar', 'en-approval': 'en' };
/** The tool each scenario's request is for, which the end-of-reply announcement names (T5.1). */
const waitingTool: Record<Scenario, string> = { 'ar-approval': 'deleteDrafts', 'en-approval': 'send_outreach' };

/** "Approved · 2:14 PM" and its Arabic: the time is this device's, so any time will do. */
const approvedAt = {
  ar: /^تمت الموافقة · \d{1,2}:\d{2}\s(ص|م)$/,
  en: /^Approved · \d{1,2}:\d{2}\s(AM|PM)$/,
} as const;

async function open(page: Page, scenario: Scenario) {
  const locale = locales[scenario];
  const strings = createStrings(locale);
  await page.goto(`/${locale}/demo`);
  await page.getByRole('combobox', { name: pickerLabel[locale] }).selectOption(scenario);
  const box = page.getByRole('textbox', { name: strings.composerPlaceholder });
  await expect(box).toHaveValue(fixtures[scenario].prompt);
  const replies = page.locator('[data-hiwar="message"][data-role="assistant"]');
  const requests = page.locator('[data-hiwar="approval"]');
  return {
    locale,
    strings,
    box,
    replies,
    requests,
    calls: page.locator('[data-hiwar="tool-call"]'),
    announcer: page.locator('[data-hiwar="announcer"]'),
    approve: (request: Locator) => request.getByRole('button', { name: strings.approve }),
    reject: (request: Locator) => request.getByRole('button', { name: strings.reject }),
    reasonField: (request: Locator) => request.getByRole('textbox', { name: strings.rejectReason }),
    /** Sends the scenario's own question and waits for the reply to stop at its request. */
    async ask() {
      await box.press('Enter');
      await expect(replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      await expect(requests.last()).toHaveAttribute('data-state', 'pending');
    },
  };
}

/** Holds the next request to the replay route until `release()`: the call then stays "running" long enough to look at. */
async function holdNextRequest(page: Page) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/api\/chat\?/, async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

const violationsOf = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

for (const scenario of ['en-approval', 'ar-approval'] as const) {
  const locale = locales[scenario];
  const fixture = fixtures[scenario];
  const continuation = fixture.continuation!;

  test.describe(`/${locale}: ${scenario}`, () => {
    test('the reply stops at the request: what is asked, Approve and Reject, and the reply’s first words announced', async ({ page }) => {
      const d = await open(page, scenario);
      await d.ask();

      const request = d.requests.last();
      await expect(d.requests).toHaveCount(1);
      // A named group: the title is its name, so a screen reader says what the buttons answer.
      await expect(page.getByRole('group', { name: d.strings.approvalNeeded })).toHaveCount(1);
      await expect(d.approve(request)).toBeVisible();
      await expect(d.reject(request)).toBeVisible();
      await expect(request).toContainText(d.strings.nothingSentUntilApproved);
      // The call that waits has no card of its own: the request stands for it.
      await expect(d.calls.filter({ has: page.getByText(/send_outreach|deleteDrafts/) })).toHaveCount(0);
      // The first sentence ends with a full stop, so the request follows after a space (T5.1).
      await expect(d.announcer).toHaveText(
        `${d.strings.replyFinished}: ${firstSentence(fixture.reply, locale)} ${d.strings.approvalNeeded}: ${waitingTool[scenario]}`,
      );
      expect(await violationsOf(page)).toEqual([]);
    });

    test('Approve locks the card, focus lands on its result, the call runs, and the same reply goes on', async ({ page }) => {
      const d = await open(page, scenario);
      await d.ask();
      const release = await holdNextRequest(page);

      const request = d.requests.last();
      const approve = d.approve(request);
      await approve.focus();
      await page.keyboard.press('Enter');

      // While the answer is on its way: the card is locked, and the call it let through is running.
      await expect(request).toHaveAttribute('data-state', 'approved');
      await expect(request.locator('[data-hiwar="approval-result"]')).toHaveText(approvedAt[locale]);
      await expect(request.locator('[data-hiwar="approval-result"]')).toBeFocused();
      await expect(request.getByRole('button')).toHaveCount(0);
      await expect(d.calls.last()).toHaveAttribute('data-state', 'running');
      await expect(d.replies.last()).toHaveAttribute('data-status', 'streaming');
      await expect(d.announcer).toHaveText('');

      release();
      await expect(d.replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      await expect(d.calls.last()).toHaveAttribute('data-state', 'done');
      // The same reply, not a second one: the closing words came into the message that asked.
      await expect(d.replies).toHaveCount(1);
      await expect(d.replies.first()).toContainText(continuation.approved.reply);
      await expect(d.replies.first()).toContainText(fixture.reply.split('\n\n')[0]!);
      await expect(request).toHaveAttribute('data-state', 'approved');
      await expect(d.announcer).toHaveText(`${d.strings.replyFinished}: ${firstSentence(continuation.approved.reply, locale)}`);
      // Focus stayed where the answer put it.
      await expect(request.locator('[data-hiwar="approval-result"]')).toBeFocused();
      expect(await violationsOf(page)).toEqual([]);
    });

    test('Reject with a reason: the reason goes to the server, shows on the card, and the call never runs', async ({ page }) => {
      const d = await open(page, scenario);
      await d.ask();
      const reason = locale === 'ar' ? 'هذه المسودات ما زلت أحتاجها.' : 'Wrong city for this campaign.';

      const request = d.requests.last();
      await d.reject(request).click();
      await expect(d.reasonField(request)).toBeFocused();
      await d.reasonField(request).fill(reason);
      const sent = page.waitForRequest((r) => r.url().includes('/api/chat') && r.method() === 'POST');
      await page.keyboard.press('Enter');

      // What the SDK sends back: the assistant message that asked, its call answered with "no" and the reason.
      const body = (await sent).postDataJSON() as { trigger: string; messages: { id: string; parts: { state?: string; approval?: object }[] }[] };
      expect(body.trigger).toBe('submit-message');
      const part = body.messages.at(-1)!.parts.find((p) => p.state === 'approval-responded');
      expect(part?.approval).toMatchObject({ approved: false, reason });

      await expect(request).toHaveAttribute('data-state', 'rejected');
      await expect(request.locator('[data-hiwar="approval-result"]')).toHaveText(d.strings.rejected);
      await expect(request.locator('[data-hiwar="approval-result"]')).toBeFocused();
      await expect(request).toContainText(`${d.strings.reasonLabel} ${reason}`);
      await expect(request.getByRole('button')).toHaveCount(0);

      await expect(d.replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      await expect(d.replies).toHaveCount(1);
      await expect(d.replies.first()).toContainText(continuation.rejected.reply);
      // The denied call has no card: only the search, in the English scenario, which finished before the ask.
      await expect(d.calls).toHaveCount(scenario === 'en-approval' ? 1 : 0);
      await expect(d.announcer).toHaveText(`${d.strings.replyFinished}: ${firstSentence(continuation.rejected.reply, locale)}`);
      expect(await violationsOf(page)).toEqual([]);
    });

    test('Reject with nothing typed: no reason on the card, and none sent', async ({ page }) => {
      const d = await open(page, scenario);
      await d.ask();

      const request = d.requests.last();
      await d.reject(request).click();
      const sent = page.waitForRequest((r) => r.url().includes('/api/chat') && r.method() === 'POST');
      await page.keyboard.press('Enter');

      const body = (await sent).postDataJSON() as { messages: { parts: { state?: string; approval?: { approved: boolean; reason?: string } }[] }[] };
      const approval = body.messages.at(-1)!.parts.find((p) => p.state === 'approval-responded')!.approval!;
      expect(approval.approved).toBe(false);
      expect(approval.reason ?? '').toBe('');

      await expect(request).toHaveAttribute('data-state', 'rejected');
      await expect(request.locator('[data-hiwar="approval-result"]')).toHaveText(d.strings.rejected);
      await expect(request).not.toContainText(d.strings.reasonLabel);
      await expect(d.replies.last()).toContainText(continuation.rejected.reply, REPLY_TIMEOUT);
    });

    test('Escape in the reason field goes back to the two buttons with nothing sent', async ({ page }) => {
      const d = await open(page, scenario);
      await d.ask();

      const request = d.requests.last();
      let posts = 0;
      page.on('request', (r) => {
        if (r.url().includes('/api/chat') && r.method() === 'POST') posts++;
      });
      await d.reject(request).click();
      await d.reasonField(request).fill('half a reason');
      await page.keyboard.press('Escape');

      await expect(d.reasonField(request)).toHaveCount(0);
      await expect(d.reject(request)).toBeFocused();
      await expect(request).toHaveAttribute('data-state', 'pending');
      expect(posts).toBe(0);
    });
  });
}

// Until T5.1 a second question could be sent while a request waited, which left the first without
// buttons. The demo now holds Send until it is answered (e2e/a11y.spec.ts); that an older request has
// no buttons is still covered for apps that don't hold, in registry/hiwar/ui/thread.test.tsx.
test('the same scenario asked again after an answer gets a request of its own, and answering it answers that one', async ({ page }) => {
  const d = await open(page, 'en-approval');
  const approved = fixtures['en-approval'].continuation!.approved.reply;
  await d.ask();
  const older = d.requests.nth(0);
  await d.approve(older).click();
  await expect(older).toHaveAttribute('data-state', 'approved');
  await expect(d.replies.last()).toContainText(approved, REPLY_TIMEOUT);
  await expect(d.replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);

  await d.box.fill('Ask again');
  await d.box.press('Enter');
  await expect(d.replies).toHaveCount(2);
  await expect(d.replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
  await expect(d.requests).toHaveCount(2);
  const newer = d.requests.nth(1);
  await expect(newer).toHaveAttribute('data-state', 'pending');

  // Each request has an id of its own, so this answers the second one and leaves the first as it was.
  await d.approve(newer).click();
  await expect(newer).toHaveAttribute('data-state', 'approved');
  await expect(d.replies.last()).toContainText(approved, REPLY_TIMEOUT);
  await expect(older).toHaveAttribute('data-state', 'approved');
  await expect(d.replies).toHaveCount(2);
  expect(await violationsOf(page)).toEqual([]);
});
