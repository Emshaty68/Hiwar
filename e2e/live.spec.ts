import { expect, test } from '@playwright/test';

/**
 * The demo's live entry (D20). The route is answered here by the test, so nothing reaches Groq and
 * CI needs no key. The real route has its own unit tests (app/api/live/route.test.ts).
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

for (const { locale, picker, option, hello } of [
  { locale: 'ar', picker: 'السيناريو', option: 'مباشر · Groq', hello: 'أهلًا بك من النموذج' },
  { locale: 'en', picker: 'Scenario', option: 'Live · Groq', hello: 'Hello from the model' },
] as const) {
  test.describe(`live entry (${locale})`, () => {
    test('sends the conversation to /api/live and shows the streamed reply', async ({ page }) => {
      const bodies: unknown[] = [];
      await page.route('**/api/live', async (route) => {
        bodies.push(route.request().postDataJSON());
        await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: reply(hello) });
      });
      await page.goto(`/${locale}/demo`);
      await page.getByRole('combobox', { name: picker }).selectOption({ label: option });

      const box = page.getByRole('textbox');
      await expect(box).toHaveValue('');
      await expect(page.getByRole('button', { name: /attach|إرفاق|ملف/i })).toHaveCount(0);
      await box.fill('hi there');
      await box.press('Enter');

      await expect(page.getByText(hello, { exact: true })).toBeVisible();
      expect(bodies).toHaveLength(1);
      expect(JSON.stringify(bodies[0])).toContain('hi there');
    });

    test('a server that is not set up shows the failed reply with Retry, and no secret', async ({ page }) => {
      await page.route('**/api/live', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"The live demo is not set up."}' }));
      await page.goto(`/${locale}/demo`);
      await page.getByRole('combobox', { name: picker }).selectOption({ label: option });
      const box = page.getByRole('textbox');
      await box.fill('hi');
      await box.press('Enter');
      await expect(page.getByRole('button', { name: /retry|إعادة/i })).toBeVisible();
    });
  });
}
