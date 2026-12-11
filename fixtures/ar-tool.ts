import { textChunks, toolInputChunks } from './build';
import type { Fixture } from './types';

// A tool call that succeeds, between two texts, in two steps as streamText sends them:
// the model says what it will do, calls the tool, gets its output, then answers. The card shows the
// call finished, so closed (ToolCallCard: T3.1).
const before = 'سأبحث في دروس الدورة.';
const after = 'وجدت درسين: **الدرس 4** يشرح متى تعمل دالة التنظيف، و**الدرس 7** يطبّقها على جلب البيانات.';
const call = { toolCallId: 'call-search-1', toolName: 'searchLessons' };

export const arTool: Fixture = {
  id: 'ar-tool',
  locale: 'ar',
  title: 'عربي · استدعاء أداة',
  prompt: 'ابحث في الدروس عن دالة التنظيف',
  reply: [before, after].join('\n\n'),
  chunks: [
    { type: 'start', messageId: 'msg-ar-tool' },
    { type: 'start-step' },
    ...textChunks('text-1', before),
    ...toolInputChunks({ ...call, input: { query: 'دالة التنظيف في useEffect', limit: 2 } }),
    {
      type: 'tool-output-available',
      toolCallId: call.toolCallId,
      output: {
        results: [
          { title: 'الدرس 4: التأثيرات الجانبية', url: 'https://example.com/lessons/4' },
          { title: 'الدرس 7: جلب البيانات', url: 'https://example.com/lessons/7' },
        ],
      },
    },
    { type: 'finish-step' },
    { type: 'start-step' },
    ...textChunks('text-2', after),
    { type: 'finish-step' },
    { type: 'finish' },
  ],
};
