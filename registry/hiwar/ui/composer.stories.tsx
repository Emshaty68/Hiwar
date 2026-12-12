import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useRef, useState } from 'react';
import { fn } from 'storybook/test';
import { detectDirection } from '../core/direction';
import type { HiwarChat } from '../core/types';
import { Composer, type ComposerProps } from './composer';

/**
 * Composer (T1.6): the message box. It grows with its text, takes the direction of what is typed,
 * sends on Enter (Shift+Enter adds a line, an IME never sends) and turns Send into Stop while a
 * reply streams. Height and layout are checked in e2e/storybook/composer.spec.ts.
 */
const meta = {
  title: 'Hiwar/Composer',
  component: Composer,
  args: { status: 'idle', onSend: fn(), onStop: fn() },
  argTypes: { status: { control: 'inline-radio', options: ['idle', 'streaming', 'error'] } },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Composer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

/** Arabic with English terms: right to left. */
export const ArabicText: Story = { args: { defaultValue: 'اشرح لي دالة التنظيف في useEffect' } };

export const EnglishText: Story = { args: { defaultValue: 'Explain the cleanup function in useEffect' } };

/** Starts with an English word but is mostly Arabic, so it is RTL (`dir="auto"` would make it LTR). */
export const MostlyArabic: Story = { args: { defaultValue: 'React هي مكتبة لبناء الواجهات، فكيف أبدأ بها؟' } };

/** Grows to eight lines, then scrolls. */
export const LongText: Story = {
  args: {
    defaultValue: Array.from({ length: 12 }, (_, index) => `السطر ${index + 1}: سؤال طويل عن useEffect`).join('\n'),
  },
};

/** While a reply streams, Send becomes Stop and the keyboard hint goes away. */
export const Streaming: Story = { args: { status: 'streaming' } };

/** In a narrow box (a phone), the keyboard hint is hidden. */
export const Narrow: Story = {
  args: { defaultValue: 'سؤال قصير' },
  decorators: [
    (Story) => (
      <div className="w-[320px]">
        <Story />
      </div>
    ),
  ],
};

/** Try it: each message "streams" for three seconds; Stop ends it early. */
export const TryIt: Story = { render: (args) => <TryItComposer {...args} /> };

function TryItComposer(args: ComposerProps) {
  const [status, setStatus] = useState<HiwarChat['status']>('idle');
  const [sent, setSent] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="flex flex-col gap-4">
      <Composer
        {...args}
        status={status}
        onSend={(text) => {
          args.onSend(text);
          setSent((previous) => [...previous, text]);
          setStatus('streaming');
          timer.current = setTimeout(() => setStatus('idle'), 3000);
        }}
        onStop={() => {
          args.onStop();
          clearTimeout(timer.current);
          setStatus('idle');
        }}
      />
      {/* Under the box, so a new line here doesn't move it: in a chat, the box stays at the bottom. */}
      <ol data-testid="sent" className="flex flex-col gap-2 text-sm">
        {sent.map((text, index) => (
          <li key={index} dir={detectDirection(text)} className="whitespace-pre-wrap">
            {text}
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * With attachments (T4.2): a paperclip, paste and drop add files as chips above the text. Images
 * (a preview) and PDFs and text up to 4 MB each, five at most; a file that is turned away keeps a
 * red chip with its reason. Try it: pick a .zip, or five images and one more.
 */
export const Attachments: Story = { args: { attachments: true, defaultValue: 'ما هذه الصورة؟' } };

/** The same with tighter rules, so the three reasons are easy to reach: PDF only, 1 kB, two files. */
export const AttachmentRules: Story = {
  args: { attachments: { accept: ['application/pdf'], maxBytes: 1000, maxFiles: 2 } },
};
