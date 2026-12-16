import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

/**
 * Folder boundaries from docs/ARCHITECTURE.md §2:
 *   core  ←  ui  ←  adapters/ai-sdk  ←  app
 * Only adapters/ai-sdk may import the AI SDK. core has no React. ui never reaches into adapters.
 */
const AI_SDK = {
  group: ['ai', 'ai/*', '@ai-sdk/*'],
  message: 'Only registry/hiwar/adapters/ai-sdk may import the AI SDK (ARCHITECTURE.md §2).',
};
const UI_LAYER = {
  group: ['**/ui', '**/ui/**'],
  message: 'This layer must not depend on registry/hiwar/ui (ARCHITECTURE.md §2).',
};
const ADAPTERS_LAYER = {
  group: ['**/adapters', '**/adapters/**'],
  message: 'This layer must not depend on registry/hiwar/adapters (ARCHITECTURE.md §2).',
};
const REACT_AND_NEXT = {
  group: ['react', 'react/*', 'react-dom', 'react-dom/*', 'next', 'next/*'],
  message: 'registry/hiwar/core is plain TypeScript: no React or Next.js (ARCHITECTURE.md §2).',
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['registry/hiwar/core/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [REACT_AND_NEXT, AI_SDK, UI_LAYER, ADAPTERS_LAYER] }],
    },
  },
  {
    files: ['registry/hiwar/ui/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [AI_SDK, ADAPTERS_LAYER] }],
    },
  },
  {
    files: ['registry/hiwar/adapters/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [UI_LAYER] }],
    },
  },
  globalIgnores([
    // examples/ are their own apps, with their own lint and types: run them from there.
    'examples/**',
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'playwright-report/**',
    'test-results/**',
    'public/r/**',
    'public/storybook/**',
    'storybook-static/**',
  ]),
]);

export default eslintConfig;
