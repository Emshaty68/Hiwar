import { defineConfig, devices } from '@playwright/test';

const APP_PORT = 3100;
const STORYBOOK_PORT = 6106;
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
  },
  // Chromium only until T4.3 adds a mobile project (docs/WORKFLOW.md).
  projects: [
    {
      name: 'app',
      testIgnore: /storybook[\\/]/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${APP_PORT}` },
    },
    {
      // Component-level checks (tokens, a11y) against the built Storybook.
      name: 'storybook',
      testMatch: /storybook[\\/].*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${STORYBOOK_PORT}` },
    },
  ],
  // Both servers run production builds. CI builds them in earlier steps; locally we build here.
  webServer: [
    {
      command: isCI ? `pnpm start --port ${APP_PORT}` : `pnpm build && pnpm start --port ${APP_PORT}`,
      url: `http://localhost:${APP_PORT}/ar`,
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
    {
      command: `${isCI ? '' : 'pnpm build-storybook && '}pnpm exec vite preview --outDir storybook-static --port ${STORYBOOK_PORT} --strictPort`,
      url: `http://localhost:${STORYBOOK_PORT}/iframe.html`,
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
  ],
});
