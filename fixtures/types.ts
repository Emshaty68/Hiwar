import type { UIMessageChunk } from 'ai';
import type { Locale } from '@/registry/hiwar/core/types';

/**
 * A fixture is one scripted assistant reply, stored as AI SDK UI message stream chunks
 * (docs/ARCHITECTURE.md §7). The demo and e2e replay it through /api/chat; stories and
 * unit tests fold it into a message. Same chunks everywhere, so every layer sees the same reply.
 */
export interface Fixture {
  id: string;
  locale: Locale;
  /** What the fixture is for (shown in the demo's scenario picker). */
  title: string;
  /** The user message that leads to this reply. */
  prompt: string;
  /** The full reply text, for assertions. */
  reply: string;
  chunks: UIMessageChunk[];
}
