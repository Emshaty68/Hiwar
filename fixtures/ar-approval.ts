import { textChunks, toolInputChunks } from './build';
import type { Fixture } from './types';

// A tool that needs a person's yes: the reply ends with the call waiting for approval
// (ApprovalCard and the continuation after a decision: T3.2).
const reply = 'وجدت ثلاث مسودات لم تُعدَّل منذ أكثر من 90 يومًا. سأحذفها بعد موافقتك.';
const call = { toolCallId: 'call-delete-1', toolName: 'deleteDrafts' };

export const arApproval: Fixture = {
  id: 'ar-approval',
  locale: 'ar',
  title: 'عربي · طلب موافقة',
  prompt: 'احذف المسودات القديمة من الدورة',
  reply,
  chunks: [
    { type: 'start', messageId: 'msg-ar-approval' },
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
};
