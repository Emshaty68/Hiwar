import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { fixtures } from '@/fixtures';
import type { HiwarMessage, HiwarStatus } from '../core/types';
import { Message } from './message';

/**
 * Message (T1.5): the user's bubble and the assistant's reply in every state. The toolbar
 * switches the UI language, direction and theme; the message text keeps its own direction.
 */
const user = (text: string): HiwarMessage => ({ id: 'u1', role: 'user', status: 'complete', parts: [{ type: 'text', text }] });

const reply = (status: HiwarStatus, text?: string): HiwarMessage => ({
  id: `a-${status}-${text ? 'text' : 'empty'}`,
  role: 'assistant',
  status,
  parts: text ? [{ type: 'text', text }] : [],
  ...(status === 'error' && { error: { message: 'Failed to fetch', retryable: true } }),
});

const partial = fixtures['ar-basic'].reply.slice(0, 95);

const meta = {
  title: 'Hiwar/Message',
  component: Message,
  // Under a reply that has ended: Copy when it has text, and Retry, since onRetry is given (T2.4).
  args: { message: user('اشرح لي تنظيف useEffect في React 19'), onRetry: fn() },
  argTypes: { message: { control: 'object' } },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Message>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Arabic question with English terms: right to left, as in the Figma design. */
export const UserArabic: Story = {};

export const UserEnglish: Story = { args: { message: user('Can you explain useEffect cleanup in React 19?') } };

/** Wraps inside the bubble and keeps the user's own line breaks. */
export const UserLong: Story = {
  args: {
    message: user(
      'عندي مكوّن يجلب بيانات المستخدم عند تغيّر userId، وأحيانًا تظهر بيانات مستخدم قديم بعد التنقل السريع بين الصفحات.\nكيف أمنع ذلك باستخدام دالة التنظيف؟',
    ),
  },
};

export const Reply: Story = { args: { message: reply('complete', fixtures['ar-basic'].reply) } };

/** The app can name its assistant. */
export const ReplyWithName: Story = { args: { message: reply('complete', fixtures['en-basic'].reply), assistantName: 'Scout' } };

/** Sent, and no words back yet. */
export const Waiting: Story = { args: { message: reply('streaming') } };

export const Streaming: Story = { args: { message: reply('streaming', partial) } };

export const Stopped: Story = { args: { message: reply('stopped', partial) } };

/** Stopped before any words arrived: the reply still shows that it was stopped. */
export const StoppedBeforeStart: Story = { args: { message: reply('stopped') } };

export const Failed: Story = { args: { message: reply('error', partial) } };

/** The request failed before any reply: the error still has a message to sit on. */
export const FailedBeforeStart: Story = { args: { message: reply('error') } };

/** Every state on one page, for review and for the axe check. */
export const AllStates: Story = {
  render: (args) => (
    <div className="flex flex-col gap-6">
      {[
        user('اشرح لي تنظيف useEffect في React 19'),
        user('Can you explain useEffect cleanup in React 19?'),
        reply('complete', 'دالة التنظيف هي الدالة التي تُرجعها من `useEffect`.'),
        reply('streaming'),
        reply('streaming', partial),
        reply('stopped', partial),
        reply('stopped'),
        reply('error', partial),
        reply('error'),
      ].map((message, index) => (
        <Message key={index} {...args} message={message} />
      ))}
    </div>
  ),
};
