import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useState } from 'react';
import { fn } from 'storybook/test';
import { fixtures } from '@/fixtures';
import type { HiwarMessage } from '../core/types';
import { Thread } from './thread';

/**
 * Thread (T1.5): the scrolling conversation. It stays at the newest text while a reply streams;
 * scroll up and it stays where you are, with "Jump to latest" to come back. Screen readers hear
 * one announcement when a reply ends. Scrolling is checked in e2e/storybook/thread.spec.ts.
 */
const question = (id: string, text: string): HiwarMessage => ({
  id,
  role: 'user',
  status: 'complete',
  parts: [{ type: 'text', text }],
});

const answer = (id: string, text: string, status: HiwarMessage['status'] = 'complete'): HiwarMessage => ({
  id,
  role: 'assistant',
  status,
  parts: text ? [{ type: 'text', text }] : [],
});

const { 'ar-basic': arBasic, 'ar-code': arCode, 'en-basic': enBasic } = fixtures;

const conversation: HiwarMessage[] = [
  question('u1', arBasic.prompt),
  answer('a1', arBasic.reply),
  question('u2', arCode.prompt),
  answer('a2', arCode.reply),
  question('u3', enBasic.prompt),
  answer('a3', enBasic.reply),
];

/** A long Arabic reply, so the thread has to scroll while it streams. */
const longReply = [arBasic.reply, arCode.reply, arBasic.reply].join('\n\n');

/** Streams `reply` after `history`, a few characters at a time, like a model would. */
function StreamingThread({ history, prompt, reply }: { history: HiwarMessage[]; prompt: string; reply: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= reply.length) return;
    const timer = setTimeout(() => setShown((n) => Math.min(n + 12, reply.length)), 40);
    return () => clearTimeout(timer);
  }, [shown, reply.length]);

  const live = answer('live', reply.slice(0, shown), shown < reply.length ? 'streaming' : 'complete');
  return <Thread className="flex-1" messages={[...history, question('live-q', prompt), live]} />;
}

const meta = {
  title: 'Hiwar/Thread',
  component: Thread,
  // Retry shows under the latest reply (T2.4).
  args: { messages: conversation, onRetry: fn() },
  argTypes: { messages: { control: 'object' } },
  decorators: [
    (Story) => (
      <div className="flex h-[calc(100dvh-3rem)] flex-col overflow-hidden rounded-xl border bg-background">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Thread>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Three questions and answers; it opens at the newest one. */
export const Conversation: Story = { args: { className: 'flex-1' } };

export const Empty: Story = {
  args: {
    className: 'flex-1',
    messages: [],
    empty: <p className="mt-24 text-center text-muted-foreground">اسأل عن أي درس…</p>,
  },
};

/** A reply streams in over a few seconds after two earlier answers. */
export const Streaming: Story = {
  render: () => (
    <div className="flex min-h-0 flex-1 flex-col">
      <StreamingThread history={conversation.slice(0, 4)} prompt="لخّص لي كل ما سبق" reply={longReply} />
    </div>
  ),
};
