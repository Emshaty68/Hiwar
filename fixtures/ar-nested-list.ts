import { textReplyChunks } from './build';
import type { Fixture } from './types';

// A numbered list with bullet lists nested two levels under it, with inline code and English
// names: markers, numbers and indents all belong on the right in RTL.
const reply = [
  'اتبع هذه الخطوات:',
  '',
  '1. أنشئ المشروع:',
  '   - شغّل `pnpm create next-app`',
  '   - اختر لغة TypeScript ومكتبة Tailwind عند سؤالك عنهما',
  '2. نظّم المجلدات:',
  '   - `app/` للصفحات والتخطيطات',
  '   - `components/` للمكوّنات:',
  '     - المشتركة منها في `components/ui/`',
  '     - وكل ما يخص صفحة واحدة بجانب تلك الصفحة',
  '3. شغّل خادم التطوير وافتح `localhost:3000`.',
].join('\n');

export const arNestedList: Fixture = {
  id: 'ar-nested-list',
  locale: 'ar',
  title: 'عربي · قوائم متداخلة',
  prompt: 'كيف أبدأ مشروع Next.js جديدًا؟',
  reply,
  chunks: textReplyChunks({ messageId: 'msg-ar-nested-list', text: reply }),
};
