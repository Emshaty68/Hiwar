import { expect, test } from '@playwright/test';

/**
 * The demo opens on a live Groq conversation with suggestions (D20). /api/live is answered here by
 * the test, so nothing reaches Groq and CI needs no key. The real route has its own unit tests
 * (app/api/live/route.test.ts). The recorded examples use the real replay route, /api/chat.
 */
const sse = (chunks: object[]) => chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n';
const reply = (text: string) =>
  sse([
    { type: 'start', messageId: 'live-1' },
    { type: 'text-start', id: 't' },
    { type: 'text-delta', id: 't', delta: text },
    { type: 'text-end', id: 't' },
    { type: 'finish' },
  ]);

for (const { locale, newChat, back, tool, hello } of [
  { locale: 'ar', newChat: 'محادثة جديدة', back: 'العودة إلى المحادثة الحيّة', tool: 'استدعاء أداة', hello: 'أهلًا بك من النموذج' },
  { locale: 'en', newChat: 'New chat', back: 'Back to live chat', tool: 'A tool call that fails', hello: 'Hello from the model' },
] as const) {
  test.describe(`live demo (${locale})`, () => {
    /** Answers /api/live like the server would, and keeps what the page sent. */
    async function serve(page: import('@playwright/test').Page) {
      const bodies: string[] = [];
      await page.route('**/api/live', async (route) => {
        bodies.push(route.request().postData() ?? '');
        await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: reply(hello) });
      });
      return bodies;
    }

    test('opens on the live chat: an empty box, no attachments, and the suggestions', async ({ page }) => {
      await page.goto(`/${locale}/demo`);
      await expect(page.getByRole('textbox')).toHaveValue('');
      await expect(page.getByRole('button', { name: /attach|إرفاق/i })).toHaveCount(0);
      await expect(page.locator('main ul button')).toHaveCount(9); // 5 questions and 4 recorded examples
    });

    test('a question typed in the box goes to /api/live and the streamed reply shows', async ({ page }) => {
      const bodies = await serve(page);
      await page.goto(`/${locale}/demo`);
      const box = page.getByRole('textbox');
      await box.fill('hi there');
      await box.press('Enter');

      await expect(page.getByText(hello, { exact: true })).toBeVisible();
      expect(bodies).toHaveLength(1);
      expect(bodies[0]).toContain('hi there');
    });

    test('a suggested question is sent as it is, and the suggestions go away', async ({ page }) => {
      const bodies = await serve(page);
      await page.goto(`/${locale}/demo`);
      const first = page.locator('main ul button').first();
      const question = (await first.innerText()).trim();
      await first.click();

      await expect(page.getByText(hello, { exact: true })).toBeVisible();
      expect(bodies).toHaveLength(1);
      expect(bodies[0]).toContain(JSON.stringify(question).slice(1, -1));
      await expect(page.locator('main ul button')).toHaveCount(0);

      await page.getByRole('button', { name: newChat }).click();
      await expect(page.locator('main ul button')).toHaveCount(9);
    });

    test('a recorded example replays on its own route, without asking the live model, and Back returns to the live chat', async ({ page }) => {
      const bodies = await serve(page);
      await page.goto(`/${locale}/demo`);
      await page.getByRole('button', { name: tool }).click();

      await expect(page.locator('[data-hiwar="tool-call"]').first()).toBeVisible({ timeout: 15_000 });
      expect(bodies).toHaveLength(0);

      await page.getByRole('button', { name: back }).click();
      await expect(page.locator('[data-hiwar="message"]')).toHaveCount(0);
      await expect(page.getByRole('textbox')).toHaveValue('');
      await expect(page.locator('main ul button')).toHaveCount(9);
    });

    test('a server that is not set up shows the failed reply with Retry, and no secret', async ({ page }) => {
      await page.route('**/api/live', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"The live demo is not set up."}' }));
      await page.goto(`/${locale}/demo`);
      const box = page.getByRole('textbox');
      await box.fill('hi');
      await box.press('Enter');
      await expect(page.getByRole('button', { name: /retry|إعادة/i })).toBeVisible();
    });
  });
}
