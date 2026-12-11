import { textReplyChunks } from './build';
import type { Fixture } from './types';

// Arabic lines that start with an English word: a heading, paragraphs, list items and bold.
// HTML's dir="auto" goes by the first letter and would make each of them LTR; Hiwar counts
// every letter, so they stay RTL (ARCHITECTURE.md §5).
const reply = [
  '## React 19 والتأثيرات',
  '',
  'useEffect تعمل بعد أن يرسم المتصفح الشاشة، فلا تؤخّر ظهور الواجهة.',
  '',
  'useLayoutEffect تعمل قبل الرسم مباشرة، لذلك تناسب قياس العناصر قبل أن يراها المستخدم.',
  '',
  '- Strict Mode يشغّل كل تأثير مرتين أثناء التطوير ليكشف التنظيف الناقص.',
  '- DOM يكون محدَّثًا في الحالتين عندما يعمل التأثير.',
  '',
  '**Tip:** ابدأ بـ useEffect، وانتقل إلى useLayoutEffect فقط إذا رأيت وميضًا في الواجهة.',
].join('\n');

export const arLatinStart: Fixture = {
  id: 'ar-latin-start',
  locale: 'ar',
  title: 'عربي · أسطر تبدأ بكلمة إنجليزية',
  prompt: 'ما الفرق بين useEffect و useLayoutEffect؟',
  reply,
  chunks: textReplyChunks({ messageId: 'msg-ar-latin-start', text: reply }),
};
