import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { createStrings } from '../../registry/hiwar/core/strings';
import { type Combo, storyUrl, watchAddonAxe } from './story-url';

/**
 * T3.2: the ApprovalCard in a real browser, for what jsdom can't show: the Figma's sizes and where
 * each part sits in both directions, code that stays LTR in an Arabic UI, the keyboard and where
 * focus lands, long values at a phone's width, the colours in both themes, and axe. Unit tests
 * cover the rest (registry/hiwar/ui/approval-card.test.tsx).
 *
 * The tests that measure use `expect.soft`, so one run names every part that is off from the
 * Figma, not just the first.
 *
 * The times are 2:14 PM because the stories decide at 14:14 UTC and the browser runs in UTC.
 */
test.use({ timezoneId: 'UTC' });

const pages: Combo[] = [
  { locale: 'ar', dir: 'rtl', theme: 'light' },
  { locale: 'en', dir: 'ltr', theme: 'light' },
];
const allCombos: Combo[] = [...pages, ...pages.map((c) => ({ ...c, theme: 'dark' as const }))];

async function openStory(page: Page, id: string, c: Combo) {
  await page.goto(storyUrl(`hiwar-approvalcard--${id}`, c));
  // Storybook's first load is heavy; same 15 s allowance as the other specs.
  await expect(page.locator('#storybook-root')).not.toBeEmpty({ timeout: 15_000 });
  // The web fonts swap in late and move text: measure after they have. Lay out first, which starts
  // the loads of the fonts in use; `document.fonts.ready` waits only for loads already started.
  await page.evaluate(async () => {
    document.body.getBoundingClientRect();
    await document.fonts.ready;
  });
}

const card = (page: Page, state?: string) =>
  page.locator(`#storybook-root [data-hiwar="approval"]${state ? `[data-state="${state}"]` : ''}`).first();
const resultOf = (root: Locator) => root.locator('[data-hiwar="approval-result"]');
/** The box under the request that holds the tool's name and its input. */
const previewOf = (root: Locator) => root.locator('pre').locator('xpath=..');
/** The line that gives the person's reason for rejecting, once it was rejected. */
const reasonLineOf = (root: Locator) => root.locator('p', { hasText: 'هذه المسودات ما زلت أحتاجها.' });
/** The reason in the long-values story: one word with no place to break, so only `wrap-anywhere` keeps it in. */
const reasonLineLong = (root: Locator) => root.locator('p', { hasText: 'a-reason-with-no-spaces' });

type Box = { x: number; y: number; width: number; height: number };
const box = async (target: Locator): Promise<Box> => (await target.boundingBox())!;
/** From the start edge of `outer` to the start edge of `inner`, in the UI's direction. */
const startGap = (inner: Box, outer: Box, dir: Combo['dir']) =>
  dir === 'rtl' ? outer.x + outer.width - (inner.x + inner.width) : inner.x - outer.x;
/** From the end edge of `outer` to the end edge of `inner`. */
const endGap = (inner: Box, outer: Box, dir: Combo['dir']) => startGap(inner, outer, dir === 'rtl' ? 'ltr' : 'rtl');
/** From the end edge of `a` to the start edge of `b`, where `b` follows `a`. */
const between = (a: Box, b: Box, dir: Combo['dir']) => (dir === 'rtl' ? a.x - (b.x + b.width) : b.x - (a.x + a.width));
const centreY = (b: Box) => b.y + b.height / 2;
const below = (a: Box, b: Box) => b.y - (a.y + a.height);

/** What the Figma's frames are tall (5:155, 5:197, 5:225) once the preview in them is its own 66 px. */
const figma = { previewHeight: 66, pending: 256, approved: 214, rejected: 246 } as const;

for (const c of pages) {
  const strings = createStrings(c.locale);

  test.describe(`Hiwar/ApprovalCard · ${c.locale} · ${c.dir}`, () => {
    test('waiting: the header, the request and the buttons in the Figma’s sizes', async ({ page }) => {
      await openStory(page, 'pending', c);
      const root = card(page, 'pending');
      const title = root.getByText(strings.approvalNeeded, { exact: true });
      const head = title.locator('xpath=..');
      const shield = head.locator('svg.lucide-shield');
      const prose = root.getByText('الحذف نهائي ولا يمكن التراجع عنه.');
      const preview = previewOf(root);
      const name = root.getByText('deleteDrafts', { exact: true });
      const code = root.locator('pre');
      const approve = root.getByRole('button', { name: strings.approve });
      const reject = root.getByRole('button', { name: strings.reject });
      const caption = root.getByText(strings.nothingSentUntilApproved, { exact: true });
      await expect(caption).toBeVisible();
      const [r, h, s, t, p, pv, n, cd, a, rj, cap] = await Promise.all([
        box(root), box(head), box(shield), box(title), box(prose), box(preview), box(name), box(code), box(approve), box(reject), box(caption),
      ]);

      await expect.soft(root).toHaveCSS('border-radius', '14px');
      await expect.soft(root, 'the rounded corners clip what is inside').toHaveCSS('overflow', 'hidden');
      await expect.soft(root).toHaveCSS('border-top-width', '1px');

      // Header: 16 px of padding and the card's 1 px border; a 16 px shield, then the title, 8 px apart.
      expect.soft(h.height, 'header height').toBeCloseTo(44, 0);
      expect.soft(startGap(s, r, c.dir), 'shield, from the start edge').toBeCloseTo(17, 0);
      expect.soft([s.width, s.height], 'the shield is 16 px').toEqual([16, 16]);
      expect.soft(between(s, t, c.dir), 'shield to title').toBeCloseTo(8, 0);
      expect.soft(Math.abs(centreY(s) - centreY(h)), 'shield centred in the header').toBeLessThan(1);
      expect.soft(Math.abs(centreY(t) - centreY(h)), 'title centred in the header').toBeLessThan(1);
      await expect.soft(title).toHaveCSS('font-size', '14px');
      await expect.soft(title).toHaveCSS('line-height', '20px');
      await expect.soft(title).toHaveCSS('font-weight', '600');

      // Body: 16 px of padding all round, and 12 px between its parts.
      expect.soft(startGap(p, r, c.dir), 'request, from the start edge').toBeCloseTo(17, 0);
      expect.soft(below(h, p), 'header to the request').toBeCloseTo(16, 0);
      expect.soft(p.height, 'one line of 22 px').toBeCloseTo(22, 0);
      await expect.soft(prose).toHaveCSS('font-size', '14px');
      await expect.soft(prose).toHaveCSS('line-height', '22px');
      expect.soft(below(p, pv), 'request to the preview').toBeCloseTo(12, 0);
      expect.soft(below(pv, rj), 'preview to the buttons').toBeCloseTo(12, 0);
      expect.soft(below(rj, cap), 'buttons to the line under them').toBeCloseTo(12, 0);
      expect.soft(r.y + r.height - (cap.y + cap.height), 'the line under them, from the bottom edge').toBeCloseTo(17, 0);

      // The preview: a box 12 px inside, the name over the input, 4 px apart.
      await expect.soft(preview).toHaveCSS('border-radius', '10px');
      await expect.soft(preview).toHaveCSS('padding', '12px');
      expect.soft(startGap(pv, r, c.dir), 'preview, from the start edge').toBeCloseTo(17, 0);
      expect.soft(endGap(pv, r, c.dir), 'preview, from the end edge').toBeCloseTo(17, 0);
      expect.soft(n.y - pv.y, 'name, from the preview’s top edge').toBeCloseTo(12, 0);
      expect.soft(n.height, 'name, one line of 16 px').toBeCloseTo(16, 0);
      expect.soft(cd.y - (n.y + n.height), 'name to input').toBeCloseTo(4, 0);
      await expect.soft(name).toHaveCSS('font-family', /IBM Plex Mono/);
      await expect.soft(name).toHaveCSS('font-size', '12px');
      await expect.soft(name).toHaveCSS('line-height', '16px');
      await expect.soft(code).toHaveCSS('font-family', /IBM Plex Mono/);
      await expect.soft(code).toHaveCSS('font-size', '12px');
      await expect.soft(code).toHaveCSS('line-height', '18px');

      // Buttons: Approve has no border and is 36 px tall, Reject has one and is 38, 8 px apart, at the start.
      expect.soft(a.height, 'Approve height').toBeCloseTo(36, 0);
      expect.soft(rj.height, 'Reject height').toBeCloseTo(38, 0);
      expect.soft(startGap(a, r, c.dir), 'Approve, from the start edge').toBeCloseTo(17, 0);
      expect.soft(between(a, rj, c.dir), 'Approve to Reject').toBeCloseTo(8, 0);
      expect.soft(Math.abs(centreY(a) - centreY(rj)), 'centred on each other').toBeLessThan(1);
      for (const [button, label] of [[approve, 'Approve'], [reject, 'Reject']] as const) {
        await expect.soft(button, label).toHaveCSS('border-radius', '10px');
        await expect.soft(button, label).toHaveCSS('padding', '8px 16px');
        await expect.soft(button, label).toHaveCSS('font-size', '14px');
        await expect.soft(button, label).toHaveCSS('line-height', '20px');
        await expect.soft(button, label).toHaveCSS('font-weight', '500');
        expect.soft(await button.locator('svg').evaluate((el) => [el.clientWidth, el.clientHeight]), `${label}’s icon`).toEqual([16, 16]);
      }
      await expect.soft(approve).toHaveCSS('border-top-width', '0px');
      await expect.soft(reject).toHaveCSS('border-top-width', '1px');
      await expect.soft(caption).toHaveCSS('font-size', '12px');
      await expect.soft(caption).toHaveCSS('line-height', '16px');

      // The whole card, by the Figma's 256 px: the same once the preview is the Figma's 66 px tall.
      expect.soft(r.height - pv.height, 'card without its preview').toBeCloseTo(figma.pending - figma.previewHeight, 0);
    });

    test('approved: locked, the chip at the start with the time after the words', async ({ page }) => {
      await openStory(page, 'approved', c);
      const root = card(page, 'approved');
      const chip = resultOf(root);
      const [r, pv, ch] = await Promise.all([box(root), box(previewOf(root)), box(chip)]);
      const icon = await box(chip.locator('svg'));
      const time = await box(chip.locator('bdi'));

      await expect.soft(chip).toHaveText(new RegExp(`^${strings.approved} · 2:14\\sم?(PM)?$`));
      await expect.soft(chip.locator('bdi')).toHaveText(c.locale === 'ar' ? /^2:14\sم$/ : /^2:14\sPM$/);
      // Locked: no buttons and no line about pressing them.
      await expect.soft(root.getByRole('button')).toHaveCount(0);
      await expect.soft(root.getByText(strings.nothingSentUntilApproved)).toHaveCount(0);

      expect.soft(ch.height, 'chip height').toBeCloseTo(24, 0);
      await expect.soft(chip).toHaveCSS('border-radius', '20px');
      await expect.soft(chip).toHaveCSS('font-size', '12px');
      await expect.soft(chip).toHaveCSS('line-height', '16px');
      await expect.soft(chip).toHaveCSS('font-weight', '500');
      expect.soft([icon.width, icon.height], 'the chip’s icon is 14 px').toEqual([14, 14]);
      expect.soft(startGap(icon, ch, c.dir), 'the chip’s padding, at its start').toBeCloseTo(8, 0);
      expect.soft(startGap(ch, r, c.dir), 'chip, from the card’s start edge').toBeCloseTo(17, 0);
      expect.soft(ch.width, 'the chip hugs its text').toBeLessThan(pv.width / 2);
      expect.soft(below(pv, ch), 'preview to the chip').toBeCloseTo(12, 0);
      expect.soft(r.y + r.height - (ch.y + ch.height), 'chip, from the bottom edge').toBeCloseTo(17, 0);
      // The time comes last in reading order: to the right of the icon in English, to its left in Arabic.
      if (c.dir === 'rtl') expect.soft(time.x + time.width, 'the time follows the words').toBeLessThanOrEqual(icon.x);
      else expect.soft(time.x, 'the time follows the words').toBeGreaterThanOrEqual(icon.x + icon.width);
      expect.soft(r.height - ch.height - pv.height, 'card without its chip and preview').toBeCloseTo(
        figma.approved - figma.previewHeight - 24,
        0,
      );
    });

    test('rejected: the chip, and the reason the person gave under it', async ({ page }) => {
      await openStory(page, 'rejected', c);
      const root = card(page, 'rejected');
      const chip = resultOf(root);
      const line = reasonLineOf(root);
      const [r, pv, ch, l] = await Promise.all([box(root), box(previewOf(root)), box(chip), box(line)]);

      await expect.soft(chip).toHaveText(strings.rejected);
      await expect.soft(line).toHaveText(`${strings.reasonLabel} هذه المسودات ما زلت أحتاجها.`);
      await expect.soft(root.getByRole('button')).toHaveCount(0);
      expect.soft(ch.height, 'chip height').toBeCloseTo(24, 0);
      expect.soft(below(pv, ch), 'preview to the chip').toBeCloseTo(12, 0);
      expect.soft(below(ch, l), 'chip to the reason').toBeCloseTo(12, 0);
      expect.soft(startGap(l, r, c.dir), 'reason, from the start edge').toBeCloseTo(17, 0);
      expect.soft(l.height, 'one line of 20 px').toBeCloseTo(20, 0);
      expect.soft(r.y + r.height - (l.y + l.height), 'reason, from the bottom edge').toBeCloseTo(17, 0);
      await expect.soft(line).toHaveCSS('font-size', '13px');
      await expect.soft(line).toHaveCSS('line-height', '20px');
      expect.soft(r.height - pv.height, 'card without its preview').toBeCloseTo(figma.rejected - figma.previewHeight, 0);
    });

    test('without a reason or a time the chip says just that, and there is no reason line', async ({ page }) => {
      await openStory(page, 'approved-without-time', c);
      await expect(resultOf(card(page, 'approved'))).toHaveText(strings.approved);
      await openStory(page, 'rejected-without-reason', c);
      const root = card(page, 'rejected');
      await expect(resultOf(root)).toHaveText(strings.rejected);
      await expect(root.getByText(strings.reasonLabel)).toHaveCount(0);
    });

    test('the tool’s name and input are LTR code in either direction; the request’s words follow their own', async ({ page }) => {
      await openStory(page, 'pending', c);
      const root = card(page, 'pending');
      const preview = previewOf(root);
      const [pv] = await Promise.all([box(preview)]);

      for (const part of [root.getByText('deleteDrafts', { exact: true }), root.locator('pre')]) {
        await expect.soft(part).toHaveCSS('direction', 'ltr');
        // The first line starts at the preview's left edge, past its 12 px of padding, also on an RTL page.
        const left = await part.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects()[0]!.left;
        });
        expect.soft(left - pv.x, 'first line, from the preview’s left edge').toBeCloseTo(12, 0);
      }
      // Arabic words in an Arabic UI start at the right, as the page does.
      await expect.soft(root.getByText('الحذف نهائي ولا يمكن التراجع عنه.')).toHaveCSS('direction', 'rtl');
      await expect.soft(root.getByText(strings.approvalNeeded, { exact: true })).toHaveCSS('direction', c.dir);
    });

    test('the keyboard: Tab reaches Approve, then Reject; Reject asks for a reason, and Escape goes back to it', async ({ page }) => {
      await openStory(page, 'interactive', c);
      const root = card(page, 'pending');
      const approve = root.getByRole('button', { name: strings.approve });
      const reject = root.getByRole('button', { name: strings.reject });

      await page.keyboard.press('Tab');
      await expect(approve).toBeFocused();
      // The ring is a shadow; the browser's own outline would double it.
      await expect(approve).toHaveCSS('outline-style', 'none');
      await expect(approve).not.toHaveCSS('box-shadow', 'none');
      await page.keyboard.press('Tab');
      await expect(reject).toBeFocused();

      await page.keyboard.press('Enter');
      const field = root.getByRole('textbox', { name: strings.rejectReason });
      await expect(field).toBeFocused();
      await expect(root.getByRole('button')).toHaveText([strings.reject, strings.cancel]);

      await page.keyboard.type('half a reason');
      await page.keyboard.press('Escape');
      await expect(field).toHaveCount(0);
      await expect(reject).toBeFocused();
      await expect(card(page, 'pending')).toBeVisible();

      // Asked again, the words are not kept.
      await page.keyboard.press('Space');
      await expect(field).toHaveValue('');
    });

    test('the reason: a one-line field under the request, its label above, Reject and Cancel under it', async ({ page }) => {
      await openStory(page, 'pending', c);
      const root = card(page, 'pending');
      await root.getByRole('button', { name: strings.reject }).click();
      const field = root.getByRole('textbox', { name: strings.rejectReason });
      const label = root.getByText(strings.rejectReason, { exact: true });
      const confirm = root.getByRole('button', { name: strings.reject });
      const cancel = root.getByRole('button', { name: strings.cancel });
      await expect(field).toBeFocused();
      const [r, pv, l, f, k, x] = await Promise.all([box(root), box(previewOf(root)), box(label), box(field), box(confirm), box(cancel)]);

      expect.soft(startGap(l, r, c.dir), 'label, from the start edge').toBeCloseTo(17, 0);
      expect.soft(below(pv, l), 'preview to the label').toBeCloseTo(12, 0);
      expect.soft(below(l, f), 'label to the field').toBeCloseTo(8, 0);
      expect.soft(f.height, 'field height').toBeCloseTo(36, 0);
      expect.soft(startGap(f, r, c.dir), 'field, from the start edge').toBeCloseTo(17, 0);
      expect.soft(endGap(f, r, c.dir), 'field, from the end edge').toBeCloseTo(17, 0);
      expect.soft(below(f, k), 'field to the buttons').toBeCloseTo(8, 0);
      expect.soft(startGap(k, r, c.dir), 'Reject, from the start edge').toBeCloseTo(17, 0);
      expect.soft(between(k, x, c.dir), 'Reject to Cancel').toBeCloseTo(8, 0);
      await expect.soft(label).toHaveCSS('font-size', '12px');
      await expect.soft(field).toHaveCSS('border-radius', '10px');
      await expect.soft(field).toHaveCSS('font-size', '14px');
      // The field takes the direction of what is typed: an English reason on an Arabic page starts at the left.
      await field.fill('wrong city');
      await expect.soft(field).toHaveCSS('direction', 'ltr');
      await field.fill('المدينة خاطئة');
      await expect.soft(field).toHaveCSS('direction', 'rtl');
    });

    test('answering: Approve locks the card and puts focus on its result; the result is not a stop for Tab', async ({ page }) => {
      await openStory(page, 'interactive', c);
      const root = card(page, 'pending');
      await root.getByRole('button', { name: strings.approve }).focus();
      await page.keyboard.press('Space');

      const locked = card(page, 'approved');
      await expect(locked).toBeVisible();
      const chip = resultOf(locked);
      await expect(chip).toBeFocused();
      await expect(chip).toHaveText(new RegExp(`^${strings.approved} · 2:14`));
      await expect(locked.getByRole('button')).toHaveCount(0);
      // The ring shows for a keyboard user, drawn as a shadow.
      await expect(chip).toHaveCSS('outline-style', 'none');
      await expect(chip).not.toHaveCSS('box-shadow', 'none');
      await expect(chip).toHaveAttribute('tabindex', '-1');
      await page.keyboard.press('Tab');
      await expect(chip).not.toBeFocused();
    });

    test('answering: Reject with a reason locks the card, shows the reason and puts focus on the result', async ({ page }) => {
      await openStory(page, 'interactive', c);
      const root = card(page, 'pending');
      await root.getByRole('button', { name: strings.reject }).click();
      await root.getByRole('textbox', { name: strings.rejectReason }).fill('wrong city');
      await page.keyboard.press('Enter');

      const locked = card(page, 'rejected');
      await expect(locked).toBeVisible();
      await expect(resultOf(locked)).toBeFocused();
      await expect(resultOf(locked)).toHaveText(strings.rejected);
      await expect(locked.getByText(`${strings.reasonLabel} wrong city`)).toBeVisible();
      await expect(locked.getByRole('button')).toHaveCount(0);
      await expect(locked.getByRole('textbox')).toHaveCount(0);
    });

    test('answering: rejecting with nothing typed has no reason line', async ({ page }) => {
      await openStory(page, 'interactive', c);
      const root = card(page, 'pending');
      await root.getByRole('button', { name: strings.reject }).click();
      await root.getByRole('button', { name: strings.reject }).click();

      const locked = card(page, 'rejected');
      await expect(resultOf(locked)).toBeFocused();
      await expect(locked.getByText(strings.reasonLabel)).toHaveCount(0);
    });
  });
}

test.describe('Hiwar/ApprovalCard · at a phone’s width', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  for (const c of pages) {
    const strings = createStrings(c.locale);

    test(`long values wrap inside the card, and nothing scrolls sideways · ${c.dir}`, async ({ page }) => {
      await openStory(page, 'long-values', c);
      const root = card(page, 'rejected');
      const r = await box(root);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      // The name is code on one unbroken line; it wraps rather than pushing the card wider.
      for (const target of [root.getByText(/deleteEveryDraft/, { exact: false }).first(), root.locator('pre'), reasonLineLong(root)]) {
        expect(await target.evaluate((el) => el.scrollWidth <= el.clientWidth), 'its text fits its box').toBe(true);
        const b = await box(target);
        expect(b.x).toBeGreaterThanOrEqual(r.x);
        expect(b.x + b.width).toBeLessThanOrEqual(r.x + r.width);
      }
    });

    test(`the two buttons fit the card, and the reason field spans it · ${c.dir}`, async ({ page }) => {
      await openStory(page, 'pending', c);
      const root = card(page, 'pending');
      const r = await box(root);
      for (const name of [strings.approve, strings.reject]) {
        const b = await box(root.getByRole('button', { name }));
        expect.soft(b.x, `${name}, inside the card`).toBeGreaterThanOrEqual(r.x);
        expect.soft(b.x + b.width, `${name}, inside the card`).toBeLessThanOrEqual(r.x + r.width);
      }
      await root.getByRole('button', { name: strings.reject }).click();
      const f = await box(root.getByRole('textbox', { name: strings.rejectReason }));
      expect.soft(startGap(f, r, c.dir), 'field, from the start edge').toBeCloseTo(17, 0);
      expect.soft(endGap(f, r, c.dir), 'field, from the end edge').toBeCloseTo(17, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    });
  }
});

/** The Figma's colours (docs/DESIGN.md), by theme; tokens.spec.ts checks the tokens themselves. */
const look = {
  light: {
    foreground: '#1b1a17', warning: '#9a5b07', warningSoft: '#fcf1df', border: '#e4dfd6', muted: '#f0ede7', input: '#8f887c',
    primary: '#0e6b63', onPrimary: '#ffffff', approved: ['#e6f3eb', '#1b7346'], rejected: ['#fcebe8', '#b42318'],
  },
  dark: {
    foreground: '#f2efea', warning: '#f2ae57', warningSoft: '#37290f', border: '#34322e', muted: '#262522', input: '#756e62',
    primary: '#5bbdb2', onPrimary: '#0a1f1c', approved: ['#17301f', '#6ccb95'], rejected: ['#3b1d1a', '#f4877c'],
  },
} as const;

const hex = (rgb: string) =>
  '#' +
  (rgb.match(/\d+/g) ?? [])
    .slice(0, 3)
    .map((n) => Number(n).toString(16).padStart(2, '0'))
    .join('');
const css = async (target: Locator, property: string) => hex(await target.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property));

for (const c of allCombos) {
  const strings = createStrings(c.locale);
  const colours = look[c.theme];

  test(`Hiwar/ApprovalCard · amber while it waits, neutral once decided, and the chips' colours · ${c.dir} · ${c.theme}`, async ({ page }) => {
    await openStory(page, 'all-states', c);
    const [waiting, , approved, rejected] = await page.locator('#storybook-root [data-hiwar="approval"]').all();
    const headOf = (root: Locator) => root.getByText(strings.approvalNeeded, { exact: true }).locator('xpath=..');

    // Waiting: the amber border and wash, the filled Approve and the outlined Reject.
    expect.soft(await css(waiting!, 'border-top-color'), 'waiting: border').toBe(colours.warning);
    expect.soft(await css(headOf(waiting!), 'background-color'), 'waiting: header').toBe(colours.warningSoft);
    expect.soft(await css(headOf(waiting!).locator('svg'), 'color'), 'waiting: shield').toBe(colours.warning);
    const approve = waiting!.getByRole('button', { name: strings.approve });
    expect.soft(await css(approve, 'background-color'), 'Approve: fill').toBe(colours.primary);
    expect.soft(await css(approve, 'color'), 'Approve: text').toBe(colours.onPrimary);
    const reject = waiting!.getByRole('button', { name: strings.reject });
    expect.soft(await css(reject, 'border-top-color'), 'Reject: border').toBe(colours.input);
    expect.soft(await css(reject, 'color'), 'Reject: text').toBe(colours.foreground);
    await expect.soft(reject).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    // The preview is a muted box on the card's surface, in every state.
    expect.soft(await css(previewOf(waiting!), 'background-color'), 'waiting: preview').toBe(colours.muted);

    // Decided: the card's own border and a muted header, the same for both answers.
    for (const [root, name] of [[approved!, 'approved'], [rejected!, 'rejected']] as const) {
      expect.soft(await css(root, 'border-top-color'), `${name}: border`).toBe(colours.border);
      expect.soft(await css(headOf(root), 'background-color'), `${name}: header`).toBe(colours.muted);
    }
    expect.soft([await css(resultOf(approved!), 'background-color'), await css(resultOf(approved!), 'color')], 'approved chip').toEqual(colours.approved);
    expect.soft([await css(resultOf(rejected!), 'background-color'), await css(resultOf(rejected!), 'color')], 'rejected chip').toEqual(colours.rejected);
  });

  test(`Hiwar/ApprovalCard · axe finds no violations, all states, in a reply and with the reason open · ${c.dir} · ${c.theme}`, async ({ page }) => {
    const addonAxe = watchAddonAxe(page);
    const violations: string[] = [];
    const check = async (label: string) => {
      const results = await new AxeBuilder({ page }).include('#storybook-root').analyze();
      for (const v of results.violations) violations.push(`${label}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    };

    await openStory(page, 'all-states', c);
    await check('all states');
    await openStory(page, c.locale === 'ar' ? 'in-a-reply' : 'in-an-english-reply', c);
    await check('in a reply');
    await openStory(page, 'pending', c);
    await card(page, 'pending').getByRole('button', { name: strings.reject }).click();
    await expect(card(page, 'pending').getByRole('textbox', { name: strings.rejectReason })).toBeFocused();
    await check('with the reason open');
    expect(violations).toEqual([]);
    expect(addonAxe()).toEqual([]);
  });
}
