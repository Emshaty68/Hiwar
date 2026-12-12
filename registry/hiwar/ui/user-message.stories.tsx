import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import type { HiwarMessage } from '../core/types';
import { UserMessage } from './user-message';

/**
 * UserMessage (T4.1): the user's bubble, and the box it turns into when Edit is pressed. Sizes,
 * focus and colours are checked in e2e/storybook/user-message.spec.ts; keys and IME in
 * user-message.test.tsx.
 */
const text = (value: string): HiwarMessage => ({ id: 'u1', role: 'user', status: 'complete', parts: [{ type: 'text', text: value }] });

const meta = {
  title: 'Hiwar/UserMessage',
  component: UserMessage,
  args: { message: text('اشرح لي دالة التنظيف في useEffect'), onEdit: fn() },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof UserMessage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** With an Edit button under the bubble. */
export const Default: Story = {};

export const English: Story = { args: { message: text('Explain the cleanup function in useEffect') } };

/** Without `onEdit` (a reply is streaming, or the app doesn't edit): the bubble alone. */
export const NoEdit: Story = { args: { onEdit: undefined } };

/** Long text wraps inside the bubble, which stays at most 80 % of the column. */
export const LongText: Story = {
  args: {
    message: text(
      Array.from({ length: 6 }, (_, index) => `الفقرة ${index + 1}: سؤال طويل عن useEffect والفرق بين دالة التنظيف وإزالة المستمعين`)
        .concat(Array.from({ length: 60 }, () => 'سؤال').join(' '))
        .join('\n'),
    ),
  },
};

/** Edit pressed: the box with the text, focused, Send waiting for a change. */
export const Editing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: /^(تعديل|Edit)$/ }));
    await expect(await canvas.findByRole('textbox')).toHaveFocus();
  },
};

/** The box with several lines, as tall as its text, up to eight lines. */
export const EditingLongText: Story = {
  args: LongText.args,
  play: Editing.play,
};

/** A conversation's worth: sending the edit shows the new text in the bubble. */
export const TryIt: Story = { render: (args) => <EditableMessage {...args} /> };

function EditableMessage({ message: initial, onEdit }: Pick<React.ComponentProps<typeof UserMessage>, 'message' | 'onEdit'>) {
  const [message, setMessage] = useState(initial);
  return (
    <UserMessage
      message={message}
      onEdit={(id, next) => {
        onEdit?.(id, next);
        setMessage(text(next));
      }}
    />
  );
}
