// T5.3: the README's screenshots, in both languages and both themes, taken from the running demo.
//
//   pnpm build && pnpm start          (in one terminal)
//   pnpm screenshots                  (in another; BASE_URL=http://localhost:3000 by default)
//
// Writes docs/images/demo-{ar,en}-{light,dark}.png. Each shows a finished reply from a recorded
// scenario, so the images are the same every time they are taken.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://localhost:3000';
const shots = [
  { name: 'demo-ar-light', locale: 'ar', scheme: 'light', scenario: 'ar-citations' },
  { name: 'demo-ar-dark', locale: 'ar', scheme: 'dark', scenario: 'ar-approval' },
  { name: 'demo-en-light', locale: 'en', scheme: 'light', scenario: 'en-approval' },
  { name: 'demo-en-dark', locale: 'en', scheme: 'dark', scenario: 'en-tool-error' },
];
const names = {
  ar: { stop: 'إيقاف', send: 'إرسال', picker: 'السيناريو' },
  en: { stop: 'Stop', send: 'Send', picker: 'Scenario' },
};

mkdirSync('docs/images', { recursive: true });
const browser = await chromium.launch();
try {
  for (const shot of shots) {
    const context = await browser.newContext({
      viewport: { width: 1040, height: 860 },
      deviceScaleFactor: 1,
      colorScheme: shot.scheme,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto(`${base}/${shot.locale}/demo`);
    await page.waitForLoadState('networkidle');
    const text = names[shot.locale];
    await page.getByRole('combobox', { name: text.picker }).selectOption(shot.scenario);
    await page.getByRole('button', { name: text.send, exact: true }).click();
    // The reply has finished when Stop has come and gone.
    await page.getByRole('button', { name: text.stop, exact: true }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: text.stop, exact: true }).waitFor({ state: 'hidden', timeout: 30_000 });
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `docs/images/${shot.name}.png` });
    console.log(`✔ docs/images/${shot.name}.png`);
    await context.close();
  }
} finally {
  await browser.close();
}
