import type { StorybookConfig } from '@storybook/nextjs-vite';

const config: StorybookConfig = {
  // Stories live next to their component (docs/ARCHITECTURE.md §1), and the fixture gallery
  // next to the fixtures (T2.2): it imports the AI SDK and the adapter, which ui/ may not.
  stories: ['../components/**/*.stories.@(ts|tsx)', '../registry/**/*.stories.@(ts|tsx)', '../fixtures/**/*.stories.@(ts|tsx)'],
  // a11y: axe panel for manual checks while building. CI gating stays in Playwright (docs/TESTING.md).
  addons: ['@storybook/addon-a11y'],
  framework: {
    name: '@storybook/nextjs-vite',
    options: {},
  },
};

export default config;
