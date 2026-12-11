import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { UIMessage } from 'ai';
import { toHiwar } from '@/registry/hiwar/adapters/ai-sdk/to-hiwar';
import type { HiwarMessage } from '@/registry/hiwar/core/types';
import { Message } from '@/registry/hiwar/ui/message';
import { fold } from './fold';
import { fixtures, type ScenarioId, scenarioIds } from './index';

/**
 * Every fixture (ARCHITECTURE.md §7) as the demo shows it once the reply has ended: the
 * question, then the reply, folded from the fixture's chunks by the AI SDK and mapped by the
 * adapter, so it is what the app sees. The toolbar switches language, direction and theme.
 * e2e/visual takes a screenshot of each story in both directions (T2.2, D10).
 *
 * Messages show text only for now: tool calls, approvals and sources come with T3.1, T3.2 and T2.3.
 */
async function conversationOf(id: ScenarioId): Promise<HiwarMessage[]> {
  const fixture = fixtures[id];
  const question: UIMessage = { id: `question-${id}`, role: 'user', parts: [{ type: 'text', text: fixture.prompt }] };
  const reply = await fold(fixture.chunks);
  // As useChat ends such a reply: an error chunk leaves the chat in status "error".
  const failure = fixture.chunks.find((chunk) => chunk.type === 'error');
  return toHiwar([question, reply], failure ? { status: 'error', error: new Error(failure.errorText) } : { status: 'ready' });
}

/** The thread's column (thread.tsx) without its scrolling, so a screenshot gets all of it. */
function Conversation({ messages }: { messages: readonly HiwarMessage[] }) {
  return (
    <div data-testid="fixture" className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
      {messages.map((message) => (
        <Message key={message.id} message={message} />
      ))}
    </div>
  );
}

type Args = { scenario: ScenarioId };

const meta = {
  title: 'Hiwar/Fixtures',
  argTypes: { scenario: { control: 'select', options: scenarioIds } },
  loaders: [async ({ args }) => ({ messages: await conversationOf(args.scenario) })],
  render: (_args, { loaded }) => <Conversation messages={loaded.messages as HiwarMessage[]} />,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<typeof meta>;

// One story per fixture, named after its id (e2e/visual opens `hiwar-fixtures--<id>`).
export const ArBasic: Story = { args: { scenario: 'ar-basic' } };
export const EnBasic: Story = { args: { scenario: 'en-basic' } };
export const ArCode: Story = { args: { scenario: 'ar-code' } };
export const ArLatinStart: Story = { args: { scenario: 'ar-latin-start' } };
export const ArTable: Story = { args: { scenario: 'ar-table' } };
export const ArNestedList: Story = { args: { scenario: 'ar-nested-list' } };
export const ArTool: Story = { args: { scenario: 'ar-tool' } };
export const EnToolError: Story = { args: { scenario: 'en-tool-error' } };
export const ArApproval: Story = { args: { scenario: 'ar-approval' } };
export const ArCitations: Story = { args: { scenario: 'ar-citations' } };
export const ArError: Story = { args: { scenario: 'ar-error' } };
export const ArUnclosedFence: Story = { args: { scenario: 'ar-unclosed-fence' } };
