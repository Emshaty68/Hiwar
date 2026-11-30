import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Button } from './button';

/**
 * Sample story for T0.3: proves Storybook, Tailwind, the shadcn theme and the
 * locale / direction / theme toolbar work together. Hiwar's own components get
 * their stories as they are built.
 */
const meta = {
  title: 'shadcn/Button',
  component: Button,
  args: { children: 'إرسال' },
  argTypes: {
    variant: { control: 'select', options: ['default', 'outline', 'secondary', 'ghost', 'destructive', 'link'] },
    size: { control: 'select', options: ['default', 'sm', 'lg'] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Arabic: Story = {};

export const English: Story = { args: { children: 'Send' } };

/** All variants side by side; the row order follows the page direction. */
export const Variants: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-center gap-3">
      <Button {...args}>موافقة</Button>
      <Button {...args} variant="outline">
        رفض
      </Button>
      <Button {...args} variant="secondary">
        Retry
      </Button>
      <Button {...args} variant="ghost">
        إلغاء
      </Button>
    </div>
  ),
};
