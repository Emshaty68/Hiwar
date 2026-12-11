import { textChunks } from './build';
import type { Fixture } from './types';

// Two sources, then a reply that cites them as [1] and [2], once both together
// (CitationMarker and the source list: T2.3).
const reply =
  'تعمل دالة التنظيف قبل كل تشغيل جديد للتأثير [1]، ومرة أخيرة عندما يُزال المكوّن [1][2]. لذلك هي المكان المناسب لإيقاف المؤقتات وإلغاء الاشتراكات [2].';

export const arCitations: Fixture = {
  id: 'ar-citations',
  locale: 'ar',
  title: 'عربي · مصادر',
  prompt: 'متى تعمل دالة التنظيف في useEffect؟',
  reply,
  chunks: [
    { type: 'start', messageId: 'msg-ar-citations' },
    { type: 'start-step' },
    { type: 'source-url', sourceId: 'src-1', url: 'https://react.dev/reference/react/useEffect', title: 'useEffect – React' },
    { type: 'source-url', sourceId: 'src-2', url: 'https://example.com/lessons/4', title: 'الدرس 4: التأثيرات الجانبية' },
    ...textChunks('text-1', reply),
    { type: 'finish-step' },
    { type: 'finish' },
  ],
};
