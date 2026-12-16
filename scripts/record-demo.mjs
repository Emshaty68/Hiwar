// Records the demo video (docs/DEMO-VIDEO.md) from the live site with Playwright, with no captions,
// a visible cursor drawn into the page and a title and an end card, then trims and encodes it to MP4 with ffmpeg (on PATH).
//
//   pnpm demo:video        writes public/demo/hiwar-demo.mp4 (BASE_URL=https://hiwar-mu.vercel.app by default)
//
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'https://hiwar-mu.vercel.app';
const out = join(import.meta.dirname, '..', 'public', 'demo');
const raw = mkdtempSync(join(tmpdir(), 'hiwar-demo-'));
const size = { width: 1280, height: 720 };

// A cursor dot and the title/end cards, injected into every page the demo loads.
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
const card = (html) => page.evaluate((h) => window.__card(h), html);

async function pointAndClick(locator, { click = true } = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 22 });
  await wait(250);
  if (click) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
const stopButton = (name) => page.getByRole('button', { name, exact: true });

// Each step waits for the reply to finish: a live reply (Groq) takes as long as it takes.
async function replyDone(stopName) {
  await stopButton(stopName).waitFor({ state: 'visible', timeout: 30_000 });
  await stopButton(stopName).waitFor({ state: 'hidden', timeout: 90_000 });
  await wait(1200);
}
/** The nth suggestion in the nth list of the empty chat (0: live questions, 1: recorded examples). */
const chip = (list, n) => page.locator('main ul').nth(list).locator('button').nth(n);
const back = (name) => pointAndClick(page.getByRole('button', { name, exact: true }));

// 0–4 s: title card over the live chat, in Arabic.
await page.goto(`${base}/ar/demo`);
await page.waitForLoadState('networkidle');
await page.mouse.move(640, 400);
const offset = (Date.now() - started) / 1000; // the blank page before this is trimmed off
await card('<div style="font-size:54px;font-weight:700">Hiwar · حوار</div><div>Arabic-first React components for AI chat interfaces</div>');
await wait(2600);
await card('');
await wait(1200);

// A live answer from a real model: a table, streamed into the page.
await pointAndClick(chip(0, 1));
await replyDone('إيقاف');
await wait(1500);

// Recorded examples, for what a text model alone cannot show: sources, then a tool call that waits for approval.
await back('محادثة جديدة');
await wait(600);
await pointAndClick(chip(1, 2));
await replyDone('إيقاف');
await pointAndClick(page.getByRole('button', { name: /المصدر 1/ }).first());
await wait(2200);
await page.keyboard.press('Escape');
await wait(300);

await back('العودة إلى المحادثة الحيّة');
await wait(600);
await pointAndClick(chip(1, 1));
const approve = page.getByRole('button', { name: 'موافقة', exact: true });
await approve.waitFor({ state: 'visible', timeout: 30_000 });
await wait(1600);
await pointAndClick(approve);
await replyDone('إيقاف');

// The same page in English, left to right, with a live answer, then dark.
await back('العودة إلى المحادثة الحيّة');
await wait(400);
await pointAndClick(page.getByRole('link', { name: 'English' }));
await page.waitForURL('**/en/demo');
await page.waitForLoadState('networkidle');
await page.mouse.move(640, 400);
await wait(600);
await pointAndClick(chip(0, 0));
await replyDone('Stop');
await pointAndClick(page.getByRole('button', { name: 'Dark theme' }));
await wait(3200);

// End card.
await card(
  '<div style="font-size:40px;font-weight:700">Hiwar · حوار</div>' +
    '<div>hiwar-mu.vercel.app</div>' +
    '<code style="font:500 20px/1.4 ui-monospace,monospace;background:rgba(0,0,0,.25);padding:10px 16px;border-radius:10px">npx shadcn add @hiwar/thread @hiwar/composer</code>',
);
await wait(4200);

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
