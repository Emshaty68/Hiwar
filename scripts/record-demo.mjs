// Records the demo video (docs/DEMO-VIDEO.md) from the live site with Playwright, with captions and
// a visible cursor drawn into the page, then trims and encodes it to MP4 with ffmpeg (on PATH).
//
//   pnpm demo:video        writes public/demo/hiwar-demo.mp4 (BASE_URL=https://hiwar-mu.vercel.app by default)
//
// The end card's test numbers are written below by hand: update them with the README's.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'https://hiwar-mu.vercel.app';
const out = join(import.meta.dirname, '..', 'public', 'demo');
const raw = mkdtempSync(join(tmpdir(), 'hiwar-demo-'));
const size = { width: 1280, height: 720 };

// Captions, a cursor dot and the title/end cards, injected into every page the demo loads.
const overlay = () => {
  const ensure = (id, css) => {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.style.cssText = css;
      document.body.appendChild(el);
    }
    return el;
  };
  window.__caption = (text) => {
    const el = ensure(
      'demo-caption',
      'position:fixed;left:50%;bottom:150px;transform:translateX(-50%);z-index:99999;max-width:880px;padding:12px 22px;border-radius:14px;background:rgba(15,15,15,.86);color:#fff;font:600 21px/1.45 system-ui,sans-serif;text-align:center;direction:ltr;transition:opacity .35s;pointer-events:none;box-shadow:0 8px 30px rgba(0,0,0,.25)',
    );
    el.style.opacity = text ? '1' : '0';
    if (text) el.innerHTML = text;
  };
  window.__card = (html) => {
    const el = ensure(
      'demo-card',
      'position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:#0e6b63;color:#fff;font:500 22px/1.5 system-ui,sans-serif;text-align:center;direction:ltr;transition:opacity .5s;pointer-events:none',
    );
    el.style.opacity = html ? '1' : '0';
    if (html) el.innerHTML = html;
  };
  addEventListener('DOMContentLoaded', () => {
    const dot = ensure(
      'demo-cursor',
      'position:fixed;left:-40px;top:-40px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(14,107,99,.35);border:2px solid #0e6b63;z-index:100001;pointer-events:none;transition:transform .12s',
    );
    addEventListener('mousemove', (e) => {
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
    });
    addEventListener('mousedown', () => (dot.style.transform = 'scale(.7)'));
    addEventListener('mouseup', () => (dot.style.transform = 'scale(1)'));
  });
};

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: size, recordVideo: { dir: raw, size }, colorScheme: 'light', deviceScaleFactor: 1 });
await context.addInitScript(overlay);
const page = await context.newPage();
const started = Date.now();
const wait = (ms) => page.waitForTimeout(ms);
const caption = (text) => page.evaluate((t) => window.__caption(t), text);
const card = (html) => page.evaluate((h) => window.__card(h), html);

async function pointAndClick(locator, { click = true } = {}) {
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 22 });
  await wait(250);
  if (click) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
async function choose(id, label) {
  await pointAndClick(page.getByRole('combobox', { name: label }), { click: false });
  await page.getByRole('combobox', { name: label }).selectOption(id);
  await wait(400);
}
const stopButton = (name) => page.getByRole('button', { name, exact: true });

// 0–4 s: title card over the empty Arabic demo.
await page.goto(`${base}/ar/demo`);
await page.waitForLoadState('networkidle');
await page.mouse.move(640, 400);
const offset = (Date.now() - started) / 1000; // the blank page before this is trimmed off
await card('<div style="font-size:54px;font-weight:700">Hiwar · حوار</div><div>Arabic-first React components for AI chat interfaces</div>');
await wait(2600);
await card('');
await caption('Arabic first: right-to-left, Arabic strings, Arabic line height');
await wait(1400);

// 4–16 s: an Arabic reply streams in, with numbered sources.
await choose('ar-citations', 'السيناريو');
await caption('Replies stream in, with numbered sources you can open');
await pointAndClick(page.getByRole('button', { name: 'إرسال', exact: true }));
await stopButton('إيقاف').waitFor({ state: 'hidden', timeout: 30_000 });
await wait(500);
await pointAndClick(page.getByRole('button', { name: /المصدر 1/ }).first());
await wait(2200);
await page.keyboard.press('Escape');
await wait(300);

// 16–28 s: a table builds without flicker; Stop, then Retry.
await choose('ar-table', 'السيناريو');
await caption('Half-written markdown never flickers. Stop and Retry work mid-reply');
await pointAndClick(page.getByRole('button', { name: 'إرسال', exact: true }));
await stopButton('إيقاف').waitFor({ state: 'visible' });
await wait(2300);
await pointAndClick(stopButton('إيقاف'));
await wait(1400);
await pointAndClick(page.getByRole('button', { name: 'إعادة المحاولة', exact: true }).last());
await wait(3000);

// 28–40 s: an approval request holds the reply until a person answers.
await choose('ar-approval', 'السيناريو');
await caption('A tool call can wait for a person’s approval. Send is held until then');
await pointAndClick(page.getByRole('button', { name: 'إرسال', exact: true }));
const approve = page.getByRole('button', { name: 'موافقة', exact: true });
await approve.waitFor({ state: 'visible', timeout: 30_000 });
await wait(1200);
await pointAndClick(page.getByRole('button', { name: 'إرسال', exact: true }), { click: false });
await wait(1500);
await caption('Approve, and the reply goes on');
await pointAndClick(approve);
await stopButton('إيقاف').waitFor({ state: 'hidden', timeout: 30_000 });
await wait(1600);

// 40–50 s: the same components in English, with a failed tool call.
await caption('The same components in English, left to right');
await pointAndClick(page.getByRole('link', { name: 'English' }));
await page.waitForURL('**/en');
await page.waitForLoadState('networkidle');
await page.mouse.move(640, 400);
await caption('The same components in English, left to right, including a failed tool call');
await choose('en-tool-error', 'Scenario');
await pointAndClick(page.getByRole('button', { name: 'Send', exact: true }));
await stopButton('Stop').waitFor({ state: 'hidden', timeout: 30_000 });
await wait(2400);

// 50–55 s: dark theme.
await caption('Light and dark, from the OS or a switch');
await pointAndClick(page.getByRole('button', { name: 'Dark theme' }));
await wait(3800);
await caption('');

// 55–60 s: end card.
await card(
  '<div style="font-size:40px;font-weight:700">Hiwar · حوار</div>' +
    '<div>hiwar-mu.vercel.app</div>' +
    '<code style="font:500 20px/1.4 ui-monospace,monospace;background:rgba(0,0,0,.25);padding:10px 16px;border-radius:10px">npx shadcn add @hiwar/thread @hiwar/composer</code>' +
    '<div style="font-size:18px;opacity:.9">891 unit tests · 263 end-to-end tests · axe: 0 violations in Arabic and English, light and dark</div>',
);
await wait(4600);

const video = page.video();
await context.close();
await browser.close();
const webm = join(raw, 'raw.webm');
renameSync(await video.path(), webm);

const mp4 = join(out, 'hiwar-demo.mp4');
const ffmpeg = spawnSync(
  'ffmpeg',
  ['-y', '-loglevel', 'error', '-ss', offset.toFixed(2), '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-preset', 'slow', '-movflags', '+faststart', mp4],
  { stdio: 'inherit' },
);
rmSync(raw, { recursive: true, force: true });
if (ffmpeg.status !== 0) process.exit(1);
console.log(`✔ ${mp4} (trimmed ${offset.toFixed(1)} s of loading)`);
