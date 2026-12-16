import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { fixtures, type ScenarioId, scenarioIds } from '../fixtures';
import { createStrings } from '../registry/hiwar/core/strings';
import type { Locale } from '../registry/hiwar/core/types';

/**
 * T5.1: accessibility of the demo as a person without a mouse or a screen would meet it, through
 * the real hook and replay route. axe on every scenario in both languages; the Composer held while
 * an approval request waits, and the request announced; the whole page walked by Tab with a focus
 * indicator on every stop; a keyboard-only conversation (ask, Retry, Edit, Approve); and a name on
 * every control, in the page's language. Every story is checked by e2e/storybook/axe-matrix.spec.ts.
 */
const REPLY_TIMEOUT = { timeout: 20_000 };
/** The header's button while a recorded scenario is open: it leads back to the live chat. */
const backLabel = { ar: 'العودة إلى المحادثة الحيّة', en: 'Back to live chat' } as const;
/** The recorded scenario the keyboard and layout tests start in (the demo itself opens on the live chat, D20). */
const firstScenario = { ar: 'ar-basic', en: 'en-basic' } as const;
const themeLabel = { ar: 'الوضع الداكن', en: 'Dark theme' } as const;
const locales: Locale[] = ['ar', 'en'];
/** The tool each approval scenario stops at (fixtures/ar-approval.ts, fixtures/en-approval.ts). */
const approval = { ar: { id: 'ar-approval', tool: 'deleteDrafts' }, en: { id: 'en-approval', tool: 'send_outreach' } } as const;

function demo(page: Page, locale: Locale) {
  const strings = createStrings(locale);
  return {
    strings,
    box: page.getByRole('textbox', { name: strings.composerPlaceholder }),
    send: page.getByRole('button', { name: strings.send, exact: true }),
    replies: page.locator('[data-hiwar="message"][data-role="assistant"]'),
    questions: page.locator('[data-hiwar="message"][data-role="user"]'),
    announcer: page.locator('[data-hiwar="announcer"]'),
    hold: page.locator('[data-hiwar="composer-hold"]'),
    async choose(id: ScenarioId) {
      // A recorded scenario opens by link, with its question in the box.
      await page.goto(`/${locale}/demo?scenario=${id}`);
      await expect(this.box).toHaveValue(fixtures[id].prompt);
    },
    /** Sends what the box has and waits until the newest reply is no longer streaming. */
    async ask(count: number) {
      await this.box.press('Enter');
      await expect(this.replies).toHaveCount(count, REPLY_TIMEOUT);
      await expect(this.replies.last()).not.toHaveAttribute('data-status', 'streaming', REPLY_TIMEOUT);
    },
  };
}

const violationsOf = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

/** What a Tab stop is: its accessible name, and whether it shows that it has focus. */
interface Stop {
  name: string;
  role: string;
  indicated: boolean;
  position: number;
}

/**
 * Describes the focused element. "Shows focus" means its own look, or that of one of the three
 * boxes around it (the Composer's ring is on the form, not on the field), changes between focused
 * and not. Transitions are switched off first so the comparison is not read mid-fade.
 */
async function focusedStop(page: Page): Promise<Stop | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const nodes: HTMLElement[] = [el];
    for (let up = el.parentElement; nodes.length < 4 && up; up = up.parentElement) nodes.push(up);
    const look = () =>
      nodes.map((n) => {
        const s = getComputedStyle(n);
        // An outline counts only when it can be seen: its width changes under `outline-style: none` too.
        const seen = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && s.outlineColor !== 'rgba(0, 0, 0, 0)';
        const outline = seen ? `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` : 'none';
        return [outline, s.boxShadow, s.borderColor, s.backgroundColor].join('|');
      });
    const focused = look();
    el.blur();
    const blurred = look();
    el.focus();
    // The name a screen reader would read first: aria-label, then a <label>, then the text.
    const label = el.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent ?? null;
    return {
      name: (label ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60) || el.tagName,
      role: el.getAttribute('role') ?? el.tagName.toLowerCase(),
      indicated: focused.some((value, i) => value !== blurred[i]),
      position: [...document.querySelectorAll('*')].indexOf(el),
    };
  });
}

const noTransitions = (page: Page) => page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });

/** Tab from where focus is until the walk comes back round; every stop on the way. */
async function walkByTab(page: Page): Promise<Stop[]> {
  const stops: Stop[] = [];
  for (let press = 0; press < 60; press++) {
    await page.keyboard.press('Tab');
    const stop = await focusedStop(page);
    if (!stop) break; // left the page: the browser's own controls come next
    if (stops.some((s) => s.position === stop.position)) break; // came round again
    stops.push(stop);
  }
  return stops;
}

/** Presses `key` until the focused element is named `name`: how a keyboard user gets to a control. */
async function pressUntilFocused(page: Page, name: string | RegExp, key = 'Tab') {
  for (let press = 0; press < 60; press++) {
    await page.keyboard.press(key);
    const stop = await focusedStop(page);
    if (stop && (typeof name === 'string' ? stop.name === name : name.test(stop.name))) return stop;
  }
  throw new Error(`${key} never reached "${String(name)}"`);
}

for (const locale of locales) {
  const strings = createStrings(locale);

  test.describe(`/${locale}`, () => {
    test(`axe finds no violations with each scenario's reply on screen`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);
      const violations: string[] = [];
      violations.push(...(await violationsOf(page)).map((v) => `empty: ${v}`));
      for (const id of scenarioIds) {
        await d.choose(id);
        await d.ask(1);
        violations.push(...(await violationsOf(page)).map((v) => `${id}: ${v}`));
      }
      expect(violations).toEqual([]);
    });

    test('Send is held while an approval request waits, the request is announced, and Approve releases it', async ({ page }) => {
      const { id, tool } = approval[locale];
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);
      await d.choose(id);
      await d.ask(1);

      const request = page.locator('[data-hiwar="approval"]').last();
      await expect(request).toHaveAttribute('data-state', 'pending');
      // Announced with the end of the reply, with the tool's name.
      await expect(d.announcer).toContainText(`${strings.approvalNeeded}: ${tool}`);

      await expect(d.hold).toHaveText(strings.answerApprovalFirst);
      await expect(d.box).toHaveAccessibleDescription(strings.answerApprovalFirst);
      await d.box.fill('another question');
      await expect(d.send).toBeDisabled();
      await d.box.press('Enter');
      await expect(d.questions).toHaveCount(1);
      await expect(d.box).toHaveValue('another question');

      await request.getByRole('button', { name: strings.approve }).click();
      await expect(d.hold).toHaveCount(0);
      await expect(d.replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      await expect(d.send).toBeEnabled();
      await d.box.press('Enter');
      await expect(d.questions).toHaveCount(2);
    });

    test('Tab walks the whole page once, in reading order, and every stop shows that it has focus', async ({ page }) => {
      await page.goto(`/${locale}/demo?scenario=${firstScenario[locale]}`);
      await noTransitions(page);
      const d = demo(page, locale);

      const fresh = await walkByTab(page);
      expect(fresh.map((s) => s.name)).toEqual([
        locale === 'ar' ? 'حوار' : 'Hiwar',
        backLabel[locale],
        locale === 'ar' ? 'English' : 'العربية',
        themeLabel[locale],
        strings.conversation,
        strings.composerPlaceholder,
        strings.attach,
        strings.send,
      ]);

      // After a reply there are more stops, all inside the conversation, before the box.
      await d.choose(locale === 'ar' ? 'ar-basic' : 'en-basic');
      await noTransitions(page); // choose() loads the page again
      await d.ask(1);
      // Start the next walk from the top of the page again.
      await page.evaluate(() => {
        document.body.tabIndex = -1;
        document.body.focus();
        document.body.removeAttribute('tabindex');
      });
      const later = await walkByTab(page);
      const names = later.map((s) => s.name);
      for (const control of [strings.edit, strings.copy, strings.retry]) expect(names, control).toContain(control);
      expect(names.indexOf(strings.retry)).toBeLessThan(names.indexOf(strings.composerPlaceholder));

      const all = [...fresh, ...later];
      expect(all.filter((s) => !s.indicated).map((s) => s.name), 'stops with no visible focus').toEqual([]);
      // No two stops are the same element, and each comes after the one before it in the page
      // (apart from the walk's own wrap-around).
      expect(new Set(later.map((s) => s.position)).size).toBe(later.length);
      const positions = later.map((s) => s.position);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    });

    test('a conversation by keyboard alone: ask, Retry, Edit and send, Edit and Escape', async ({ page }) => {
      await page.goto(`/${locale}/demo?scenario=${firstScenario[locale]}`);
      await noTransitions(page);
      const d = demo(page, locale);
      const requests: string[] = [];
      page.on('request', (request) => {
        if (request.method() === 'POST' && request.url().includes('/api/chat')) requests.push(request.url());
      });

      await pressUntilFocused(page, strings.composerPlaceholder);
      await expect(d.box).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(d.replies).toHaveCount(1, REPLY_TIMEOUT);
      await expect(d.replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
      expect(requests).toHaveLength(1);

      // Back up to Retry, press it: the same question is asked again.
      await pressUntilFocused(page, strings.retry, 'Shift+Tab');
      await page.keyboard.press('Enter');
      await expect.poll(() => requests.length).toBe(2);
      await expect(d.replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);

      // Edit opens a box with the text, focused; Escape gives focus back to Edit; reopened, Enter sends.
      await pressUntilFocused(page, strings.edit, 'Shift+Tab');
      await page.keyboard.press('Enter');
      const editor = page.getByRole('textbox', { name: strings.editMessage });
      await expect(editor).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(editor).toHaveCount(0);
      await expect(page.getByRole('button', { name: strings.edit })).toBeFocused();

      await page.keyboard.press('Enter');
      await expect(editor).toBeFocused();
      await page.keyboard.type(' ؟');
      await page.keyboard.press('Enter');
      await expect.poll(() => requests.length).toBe(3);
      await expect(d.replies).toHaveCount(1);
      await expect(d.replies.last()).toHaveAttribute('data-status', 'complete', REPLY_TIMEOUT);
    });

    test('an approval request is answered by keyboard, and focus lands on the answer', async ({ page }) => {
      const { id } = approval[locale];
      await page.goto(`/${locale}/demo`);
      await noTransitions(page);
      const d = demo(page, locale);
      await d.choose(id);
      await noTransitions(page); // choose() loads the page again
      await pressUntilFocused(page, strings.composerPlaceholder);
      await page.keyboard.press('Enter');
      const request = page.locator('[data-hiwar="approval"]').last();
      await expect(request).toHaveAttribute('data-state', 'pending', REPLY_TIMEOUT);

      await pressUntilFocused(page, strings.approve, 'Shift+Tab');
      await page.keyboard.press('Enter');
      await expect(request).toHaveAttribute('data-state', 'approved', REPLY_TIMEOUT);
      await expect(request.locator(':focus')).toHaveCount(1);
    });

    test("every control has a name, and each label the kit writes is in the page's language", async ({ page }) => {
      test.setTimeout(300_000);
      await page.goto(`/${locale}/demo`);
      const d = demo(page, locale);
      const unnamed: string[] = [];
      const wrongLanguage: string[] = [];

      const audit = async (label: string) => {
        const found = await page.evaluate(() => {
          const named = (el: Element) => {
            const byId = el.getAttribute('aria-labelledby')?.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
            const own = el.getAttribute('aria-label') ?? byId ?? '';
            return (own || (el as HTMLElement).innerText || el.getAttribute('title') || '').trim();
          };
          const controls = [...document.querySelectorAll('button, a[href], select, input:not([hidden]), textarea, [role="button"], [role="combobox"]')];
          return controls.map((el) => ({
            name: named(el),
            // A name the kit wrote (aria-label) rather than text from the reply: only those are judged by language.
            labelled: el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby'),
            tag: el.tagName.toLowerCase(),
            // Text in another language on purpose (the language link, code) carries its own lang or dir.
            foreign: !!el.closest('[lang]:not([lang="' + document.documentElement.lang + '"]), code, pre'),
            html: el.outerHTML.slice(0, 90),
          }));
        });
        for (const control of found) {
          if (!control.name) unnamed.push(`${label}: ${control.html}`);
          else if (control.labelled && !control.foreign) {
            const arabic = /[\u0600-\u06FF]/.test(control.name);
            if (arabic !== (locale === 'ar')) wrongLanguage.push(`${label}: "${control.name}"`);
          }
        }
      };

      await audit('fresh');
      for (const id of scenarioIds) {
        await d.choose(id);
        await d.ask(1);
        await audit(id);
      }
      // The Composer's file chips: remove buttons and the file's own name.
      await d.choose('en-basic');
      await page.locator('[data-hiwar="file-input"]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') });
      await audit('with a file');

      expect(unnamed).toEqual([]);
      expect(wrongLanguage).toEqual([]);
    });
  });
}
