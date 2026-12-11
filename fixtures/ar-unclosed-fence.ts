import { textReplyChunks } from './build';
import type { Fixture } from './types';

// The reply stops inside a code block because the model hit its length limit, so the fence
// is never closed. The code must still show as a code block, LTR, to the end.
const reply = [
  'استخدم `AbortController`، وألغِ الطلب في دالة التنظيف:',
  '',
  '```tsx',
  'useEffect(() => {',
  '  const controller = new AbortController();',
  '  fetch(url, { signal: controller.signal }); // يُلغى عند الإزالة',
  '  return () => controller.abort();',
].join('\n');

export const arUnclosedFence: Fixture = {
  id: 'ar-unclosed-fence',
  locale: 'ar',
  title: 'عربي · كتلة كود لم تُغلق',
  prompt: 'كيف ألغي طلب fetch عند إزالة المكوّن؟',
  reply,
  chunks: [
    // Every chunk of a text reply except its plain finish: this one says why the reply ended.
    ...textReplyChunks({ messageId: 'msg-ar-unclosed-fence', text: reply }).slice(0, -1),
    { type: 'finish', finishReason: 'length' },
  ],
};
