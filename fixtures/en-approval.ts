import { textChunks, toolInputChunks } from './build';
import type { Continuation, Fixture } from './types';

// The agent screen of the Figma: a search that needs nobody's yes, then a message to three
// candidates that does. The reply ends with the second call waiting for approval (ApprovalCard,
// T3.2). `continuation` is what follows the answer: approved, the message is sent and the reply goes
// on; rejected, the call is denied and the reply says nothing was sent.
const intro =
  'All three are based in Riyadh, available in March, and have worked on modest-fashion campaigns before. I drafted one message for them below.';
const search = { toolCallId: 'call-search-1', toolName: 'search_talent' };
const send = { toolCallId: 'call-send-1', toolName: 'send_outreach' };
const messageId = 'msg-en-approval';

const sentText = 'Sent. Sara, Noura and Lina have it now, and I will tell you when one of them replies.';
const heldText = "Understood, I haven't sent anything. Tell me what to change in the message and I will draft it again.";

// The stream after the answer starts with the call's outcome, before any step: the server runs an
// approved tool (or denies it) first, then asks the model what to say.
const approved: Continuation = {
  reply: sentText,
  chunks: [
    { type: 'start', messageId },
    { type: 'tool-output-available', toolCallId: send.toolCallId, output: { sent: 3 } },
    { type: 'start-step' },
    ...textChunks('text-2', sentText),
    { type: 'finish-step' },
    { type: 'finish' },
  ],
};

const rejected: Continuation = {
  reply: heldText,
  chunks: [
    { type: 'start', messageId },
    { type: 'tool-output-denied', toolCallId: send.toolCallId },
    { type: 'start-step' },
    ...textChunks('text-2', heldText),
    { type: 'finish-step' },
    { type: 'finish' },
  ],
};

export const enApproval: Fixture = {
  id: 'en-approval',
  locale: 'en',
  title: 'English · a request for approval',
  prompt: 'Find 3 models in Riyadh for a Ramadan shoot.',
  reply: intro,
  chunks: [
    { type: 'start', messageId },
    { type: 'start-step' },
    ...toolInputChunks({ ...search, input: { city: 'Riyadh', category: 'model', month: 'March' } }),
    { type: 'tool-output-available', toolCallId: search.toolCallId, output: 'Found 3 matches: Sara A. (سارة), Noura K., Lina M.' },
    { type: 'finish-step' },
    { type: 'start-step' },
    ...textChunks('text-1', intro),
    ...toolInputChunks({
      ...send,
      input: {
        to: ['sara', 'noura', 'lina'],
        message: 'Hi {name}, we are casting for a Ramadan campaign in Riyadh. Are you free for a one-day shoot in March?',
      },
    }),
    {
      type: 'tool-approval-request',
      approvalId: 'approval-send-1',
      toolCallId: send.toolCallId,
      reason: 'Scout wants to send this message to 3 candidates.',
    },
    { type: 'finish-step' },
    { type: 'finish' },
  ],
  continuation: { approved, rejected },
};
