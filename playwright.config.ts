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
  // Screenshots are per platform (D10): CI compares with e2e/__screenshots__/linux (committed),
  // your machine with its own folder (git-ignored). docs/WORKFLOW.md "Visual tests".
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{testFilePath}/{arg}{ext}',
  // CI never writes a missing baseline: Linux baselines come from the "Update visual baselines" workflow.
  updateSnapshots: isCI ? 'none' : 'default',
  // Chromium only (docs/WORKFLOW.md); the `mobile` project is Chromium with a phone's viewport and touch.
  projects: [
    {
      name: 'app',
      testIgnore: [/storybook[\\/]/, /visual[\\/]/, /mobile[\\/]/],
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${APP_PORT}` },
    },
    {
      // The demo on a phone (T4.3): 375 x 812, touch, so `(pointer: coarse)` is true and Enter adds a line.
      name: 'mobile',
      testMatch: /mobile[\\/].*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        baseURL: `http://localhost:${APP_PORT}`,
      },
    },
    {
      // Component-level checks (tokens, a11y) against the built Storybook.
      name: 'storybook',
      testMatch: /storybook[\\/].*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${STORYBOOK_PORT}` },
    },
    {
      // Screenshots of the fixture gallery (T2.2). Not part of `pnpm e2e`: run `pnpm visual`.
      name: 'visual',
      testMatch: /visual[\\/].*\.spec\.ts/,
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
