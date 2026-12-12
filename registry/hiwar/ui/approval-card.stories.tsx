import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import type { Approval, HiwarMessage, HiwarToolPart } from '../core/types';
import { ApprovalCard } from './approval-card';
import { Message } from './message';

/**
 * ApprovalCard (T3.2): a tool call that needs a person's yes, in each state it draws. While it
 * waits it has an amber border and the two buttons; Reject opens a one-line, optional reason.
 * Once decided the card locks and goes neutral: the same request, with the answer where the
 * buttons were. The toolbar switches the UI language, direction and theme; the tool's name and
 * input are code, so they stay LTR in every direction.
 *
 * The times are drawn in the browser's time zone, as they are for a person using the kit.
 */
const input = { draftIds: ['draft-12', 'draft-15', 'draft-21'] };
const decidedAt = '2026-12-12T14:14:00Z';

const call = (approval: Approval, state: HiwarToolPart['state'], extra: Partial<HiwarToolPart> = {}): HiwarToolPart => ({
  type: 'tool',
  id: 'call-delete-1',
  name: 'deleteDrafts',
  state,
  input,
  approval,
  ...extra,
});

const asked: Approval = { id: 'approval-1', requestReason: 'الحذف نهائي ولا يمكن التراجع عنه.' };
const approved: Approval = { ...asked, decision: 'approved', decidedAt };
const rejected: Approval = { ...asked, decision: 'rejected', reason: 'هذه المسودات ما زلت أحتاجها.' };

const meta = {
  title: 'Hiwar/ApprovalCard',
  component: ApprovalCard,
  // The buttons show when the card is given both handlers (the Thread gives them to the latest reply).
  args: { part: call(asked, 'awaiting-approval'), onApprove: fn(), onReject: fn() },
  argTypes: { part: { control: 'object' } },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ApprovalCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Waiting for a yes: the amber border, what is asked, Approve and Reject. */
export const Pending: Story = {};

/** A request that gives no words of its own shows the tool and its input alone. */
export const PendingWithoutReason: Story = { args: { part: call({ id: 'approval-1' }, 'awaiting-approval') } };

/** A request in an earlier reply, or in one that is still streaming: what is asked, with nothing to press. */
export const PendingWithoutButtons: Story = { args: { onApprove: undefined, onReject: undefined } };

/** Approved: locked and neutral, with the time of the answer. The call's own card follows it. */
export const Approved: Story = { args: { part: call(approved, 'running') } };

/** A decision from before a reload has no time to show: just "Approved". */
export const ApprovedWithoutTime: Story = { args: { part: call({ ...approved, decidedAt: undefined }, 'running') } };

/** Rejected, with the reason the person gave. */
export const Rejected: Story = { args: { part: call(rejected, 'denied') } };

export const RejectedWithoutReason: Story = { args: { part: call({ ...rejected, reason: undefined }, 'denied') } };

/** Long values wrap inside the card, whatever the direction; nothing scrolls sideways. */
export const LongValues: Story = {
  args: {
    part: call(
      {
        id: 'approval-1',
        decision: 'rejected',
        requestReason:
          'This will permanently delete every draft that has not been edited for ninety days, in all of the courses you own, and there is no way to bring them back afterwards.',
        reason:
          'a-reason-with-no-spaces-at-all-so-that-it-has-to-break-somewhere-inside-the-card-whatever-the-width-of-the-screen-it-is-read-on',
      },
      'denied',
      {
        name: 'deleteEveryDraftThatHasNotBeenEditedForNinetyDaysInAllOfTheCoursesYouOwn',
        input: {
          draftIds: ['draft-12', 'draft-15', 'draft-21'],
          note: 'وصف طويل جدًا بالعربية داخل مدخلات الأداة ليتحقق من التفاف السطر دون أن يتجاوز البطاقة حدودها',
          digest: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        },
      },
    ),
  },
};

/** Every state on one page, for review and for the axe check. */
export const AllStates: Story = {
  render: (args) => (
    <div className="flex flex-col gap-4">
      <ApprovalCard {...args} part={call(asked, 'awaiting-approval')} />
      <ApprovalCard {...args} part={call(asked, 'awaiting-approval')} onApprove={undefined} onReject={undefined} />
      <ApprovalCard {...args} part={call(approved, 'running')} />
      <ApprovalCard {...args} part={call(rejected, 'denied')} />
    </div>
  ),
};

const reply = (id: string, parts: HiwarMessage['parts'], status: HiwarMessage['status'] = 'complete'): HiwarMessage => ({
  id,
  role: 'assistant',
  status,
  parts,
});
const answer = fn();
const decline = fn();

/** The ar-approval reply as the adapter gives it while it waits: the words, then the request. */
export const InAReply: Story = {
  render: () => (
    <Message
      onApprove={answer}
      onReject={decline}
      message={reply('a-approval', [
        { type: 'text', text: 'وجدت ثلاث مسودات لم تُعدَّل منذ أكثر من 90 يومًا. سأحذفها بعد موافقتك.' },
        call(asked, 'awaiting-approval'),
      ])}
    />
  ),
};

/**
 * The en-approval reply once it has been answered: a search that is done, a few words, the
 * request as it was approved, the call it let through, and what the reply says after it.
 */
export const InAnEnglishReply: Story = {
  render: () => (
    <Message
      onApprove={answer}
      onReject={decline}
      message={reply(
        'a-en-approval',
        [
          {
            type: 'tool',
            id: 'call-search-1',
            name: 'search_talent',
            state: 'done',
            input: { city: 'Riyadh', category: 'model', month: 'March' },
            output: 'Found 3 matches: Sara A. (سارة), Noura K., Lina M.',
          },
          { type: 'text', text: 'All three are based in Riyadh and are free in March. I drafted one message for them below.' },
          {
            type: 'tool',
            id: 'call-send-1',
            name: 'send_outreach',
            state: 'running',
            input: { to: ['sara', 'noura', 'lina'], message: 'Hi {name}, are you free for a one-day shoot in March?' },
            approval: {
              id: 'approval-send-1',
              requestReason: 'Scout wants to send this message to 3 candidates.',
              decision: 'approved',
              decidedAt,
            },
          },
          { type: 'text', text: 'Sending the message to Sara, Noura and Lina…' },
        ],
        'streaming',
      )}
    />
  ),
};

/** What the adapter does with an answer: the same call, now decided, and running once it was let through. */
function Answering() {
  const [part, setPart] = useState<HiwarToolPart>(() => call(asked, 'awaiting-approval'));
  return (
    <ApprovalCard
      part={part}
      onApprove={(id) => setPart(call({ ...asked, id, decision: 'approved', decidedAt }, 'running'))}
      onReject={(id, reason) => setPart(call({ ...asked, id, decision: 'rejected', ...(reason && { reason }) }, 'denied'))}
    />
  );
}

/** Press the buttons: this card answers itself the way an adapter does, so the whole flow can be tried. */
export const Interactive: Story = { render: () => <Answering /> };
