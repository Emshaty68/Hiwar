import { textChunks, textReplyChunks } from './build';
import type { Fixture } from './types';

// The stream fails partway through a sentence: an error chunk after some text, and no
// text-end or finish. useChat ends with status "error" and keeps the text.
const reply = 'يتيح لك Suspense عرض واجهة بديلة، مثل مؤشر تحميل، بينما ينتظر';

// Retry (T2.4) gets the whole answer: the same start, finished this time.
const retryReply = `${reply} مكوّن بداخله تحميل بياناته أو شيفرته. ضع المكوّن داخل \`<Suspense>\` وحدّد الواجهة البديلة في الخاصية \`fallback\`.`;

export const arError: Fixture = {
  id: 'ar-error',
  locale: 'ar',
  title: 'عربي · خطأ أثناء الرد',
  prompt: 'اشرح لي Suspense في React',
  reply,
  chunks: [
    { type: 'start', messageId: 'msg-ar-error' },
    { type: 'start-step' },
    // The text part never ends: the stream breaks first.
    ...textChunks('text-1', reply).slice(0, -1),
    { type: 'error', errorText: 'The model stopped responding (upstream timeout).' },
  ],
  retry: { reply: retryReply, chunks: textReplyChunks({ messageId: 'msg-ar-error', text: retryReply }) },
};
