import type { StorybookConfig } from '@storybook/nextjs-vite';

const config: StorybookConfig = {
  // Stories live next to their component (docs/ARCHITECTURE.md §1).
  stories: ['../components/**/*.stories.@(ts|tsx)', '../registry/**/*.stories.@(ts|tsx)'],
  // a11y: axe panel for manual checks while building. CI gating stays in Playwright (WORKFLOW.md).
  addons: ['@storybook/addon-a11y'],
  framework: {
    name: '@storybook/nextjs-vite',
    options: {},
  },
};

export default config;
