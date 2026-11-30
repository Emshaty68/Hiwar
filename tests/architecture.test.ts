// @vitest-environment node
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Guards the folder boundaries in docs/ARCHITECTURE.md §2 by linting small snippets
 * as if they lived in each folder. If someone weakens eslint.config.mjs, this fails.
 */
let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({ cwd: process.cwd() });
});

async function restrictedImportErrors(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((m) => m.ruleId === 'no-restricted-imports');
}

describe('architecture boundaries', () => {
  it.each([
    ['registry/hiwar/ui/message.tsx', "import { useChat } from '@ai-sdk/react';"],
    ['registry/hiwar/ui/message.tsx', "import { streamText } from 'ai';"],
    ['registry/hiwar/ui/message.tsx', "import { toHiwar } from '../adapters/ai-sdk/to-hiwar';"],
    ['registry/hiwar/core/types.ts', "import { useState } from 'react';"],
    ['registry/hiwar/core/types.ts', "import { streamText } from 'ai';"],
    ['registry/hiwar/core/types.ts', "import { Thread } from '../ui/thread';"],
    ['registry/hiwar/adapters/ai-sdk/to-hiwar.ts', "import { Thread } from '../../ui/thread';"],
  ])('rejects the import in %s: %s', async (filePath, code) => {
    expect(await restrictedImportErrors(code, filePath)).toHaveLength(1);
  });

  it.each([
    ['registry/hiwar/adapters/ai-sdk/use-hiwar-chat.ts', "import { useChat } from '@ai-sdk/react';"],
    ['registry/hiwar/ui/message.tsx', "import type { HiwarMessage } from '../core/types';"],
    ['app/[locale]/page.tsx', "import { streamText } from 'ai';"],
  ])('allows the import in %s: %s', async (filePath, code) => {
    expect(await restrictedImportErrors(code, filePath)).toHaveLength(0);
  });
});
