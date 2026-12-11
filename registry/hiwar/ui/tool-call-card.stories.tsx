import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { fixtures } from '@/fixtures';
import type { HiwarMessage, HiwarToolPart } from '../core/types';
import { Message } from './message';
import { ToolCallCard } from './tool-call-card';

/**
 * ToolCallCard (T3.1): one tool call in each state it draws. A call that runs or has failed starts
 * open; a finished one starts closed, and its header opens it (Enter or Space). The toolbar
 * switches the UI language, direction and theme; the input and the result are code, so they stay
 * LTR in every direction.
 */
const input = { query: 'دالة التنظيف في useEffect', limit: 3 };
const output = {
  results: [
    { title: 'الدرس 4: التأثيرات الجانبية', url: 'https://example.com/lessons/4' },
    { title: 'الدرس 7: جلب البيانات', url: 'https://example.com/lessons/7' },
  ],
};

const call = (state: HiwarToolPart['state'], extra: Partial<HiwarToolPart> = {}): HiwarToolPart => ({
  type: 'tool',
  id: `call-${state}`,
  name: 'searchLessons',
  state,
  input,
  ...extra,
});

const timedOut = { errorText: 'Search service timed out after 10 s' };

const meta = {
  title: 'Hiwar/ToolCallCard',
  component: ToolCallCard,
  // A failed call shows Retry when the card is given onRetry (the Thread gives it to the latest reply).
  args: { part: call('done', { output }), onRetry: fn() },
  argTypes: { part: { control: 'object' } },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ToolCallCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The model is still writing the arguments: what has arrived so far, and the wait. */
export const InputStreaming: Story = { args: { part: call('input-streaming', { input: { query: 'دالة التن' } }) } };

/** The arguments are in and the tool is working. */
export const Running: Story = { args: { part: call('running') } };

/** Finished: closed, so the answer is what the reader meets. The header opens it. */
export const Done: Story = { args: { part: call('done', { output }) } };

export const DoneOpen: Story = { args: { part: call('done', { output }), defaultOpen: true } };

/** Some tools answer in plain text. */
export const TextResult: Story = {
  args: { part: call('done', { output: 'Found 3 lessons: Lesson 4, Lesson 7, Lesson 12' }), defaultOpen: true },
};

export const Failed: Story = { args: { part: call('error', timedOut) } };

/** Retry shows only when the card is given onRetry: not under an earlier reply, nor while a reply streams. */
export const FailedWithoutRetry: Story = { args: { part: call('error', timedOut), onRetry: undefined } };

/** Long values wrap inside the card, whatever the direction; nothing scrolls sideways. */
export const LongValues: Story = {
  args: {
    part: call('done', {
      name: 'searchLessonsInTheCourseCatalogByKeywordAndLevelAndLanguage',
      input: {
        query: 'a-very-long-search-phrase-with-no-spaces-at-all-so-that-it-has-to-break-somewhere-inside-the-box',
        notes: 'وصف طويل جدًا بالعربية داخل مدخلات الأداة ليتحقق من التفاف السطر دون أن يتجاوز البطاقة حدودها',
      },
      output: {
        url: 'https://example.com/lessons/4/sections/2/exercises/17/solutions/with/a/really/long/path/that/never/ends/index.html?utm_source=hiwar&utm_medium=story',
        // Nowhere to break but anywhere: only `overflow-wrap: anywhere` keeps it inside the box.
        digest: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
    }),
    defaultOpen: true,
  },
};

/** A tool's own error can be long and unbroken, a URL or a stack frame: it wraps inside its box as well. */
export const LongError: Story = {
  args: {
    part: call('error', {
      errorText:
        'connect ECONNREFUSED https://search.internal.example.com/v2/lessons/by-keyword/with/a/really/long/path/that/never/ends/index.json?token=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    }),
  },
};

/** Every state on one page, for review and for the axe check. */
export const AllStates: Story = {
  render: (args) => (
    <div className="flex flex-col gap-4">
      <ToolCallCard {...args} part={call('input-streaming', { input: { query: 'دالة التن' } })} />
      <ToolCallCard {...args} part={call('running')} />
      <ToolCallCard {...args} part={call('done', { output })} />
      <ToolCallCard {...args} part={call('done', { output })} defaultOpen />
      <ToolCallCard {...args} part={call('error', timedOut)} />
    </div>
  ),
};

const reply = (id: string, parts: HiwarMessage['parts']): HiwarMessage => ({ id, role: 'assistant', status: 'complete', parts });
const [lessonsBefore, lessonsAfter] = fixtures['ar-tool'].reply.split('\n\n') as [string, string];
const [statusBefore, statusAfter] = fixtures['en-tool-error'].reply.split('\n\n') as [string, string];
const retryReply = fn();

/** The ar-tool reply as the adapter gives it: text, the call, text. The finished call is closed. */
export const InAReply: Story = {
  render: () => (
    <Message
      onRetry={retryReply}
      message={reply('a-tool', [
        { type: 'text', text: lessonsBefore },
        { type: 'tool', id: 'call-search-1', name: 'searchLessons', state: 'done', input: { query: 'دالة التنظيف في useEffect', limit: 2 }, output },
        { type: 'text', text: lessonsAfter },
      ])}
    />
  ),
};

/** The en-tool-error reply: the call failed, and the reply goes on to say so. Retry asks for the whole reply. */
export const InAnEnglishReply: Story = {
  render: () => (
    <Message
      onRetry={retryReply}
      message={reply('a-tool-error', [
        { type: 'text', text: statusBefore },
        {
          type: 'tool',
          id: 'call-status-1',
          name: 'getDeploymentStatus',
          state: 'error',
          input: { environment: 'production' },
          errorText: 'Status service timed out after 10 s',
        },
        { type: 'text', text: statusAfter },
      ])}
    />
  ),
};
