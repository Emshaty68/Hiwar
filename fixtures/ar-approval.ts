import { textChunks, toolInputChunks } from './build';
import type { Continuation, Fixture } from './types';

// A tool that needs a person's yes: the reply ends with the call waiting for approval (ApprovalCard,
// T3.2). `continuation` is what follows the answer: approved, the call finishes and the reply goes
// on; rejected, the call is denied and the reply says nothing was deleted.
const reply = 'وجدت ثلاث مسودات لم تُعدَّل منذ أكثر من 90 يومًا. سأحذفها بعد موافقتك.';
const call = { toolCallId: 'call-delete-1', toolName: 'deleteDrafts' };
const messageId = 'msg-ar-approval';

const deleted = 'حذفتُ المسودات الثلاث، ولم يبقَ في الدورة أي مسودة قديمة.';
const kept = 'حسنًا، لم أحذف شيئًا. المسودات الثلاث كما هي.';

// The stream after the answer starts with the call's outcome, before any step: the server runs an
// approved tool (or denies it) first, then asks the model what to say.
const approved: Continuation = {
  reply: deleted,
  chunks: [
    { type: 'start', messageId },
    { type: 'tool-output-available', toolCallId: call.toolCallId, output: { deleted: 3 } },
    { type: 'start-step' },
    ...textChunks('text-2', deleted),
    { type: 'finish-step' },
    { type: 'finish' },
  ],
};

const rejected: Continuation = {
  reply: kept,
  chunks: [
    { type: 'start', messageId },
    { type: 'tool-output-denied', toolCallId: call.toolCallId },
    { type: 'start-step' },
    ...textChunks('text-2', kept),
    { type: 'finish-step' },
    { type: 'finish' },
  ],
};

export const arApproval: Fixture = {
  id: 'ar-approval',
  locale: 'ar',
  title: 'عربي · طلب موافقة',
  prompt: 'احذف المسودات القديمة من الدورة',
  reply,
  chunks: [
    { type: 'start', messageId },
    { type: 'start-step' },
    ...textChunks('text-1', reply),
    ...toolInputChunks({ ...call, input: { draftIds: ['draft-12', 'draft-15', 'draft-21'] } }),
    {
      type: 'tool-approval-request',
      approvalId: 'approval-delete-1',
      toolCallId: call.toolCallId,
      reason: 'الحذف نهائي ولا يمكن التراجع عنه.',
    },
    { type: 'finish-step' },
    { type: 'finish' },
  ],
  continuation: { approved, rejected },
};
