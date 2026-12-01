import { textReplyChunks } from './build';
import type { Fixture } from './types';

// Arabic prose with inline code, a paragraph that starts with a Latin word, and a list.
const reply = [
  'دالة التنظيف هي الدالة التي تُرجعها من `useEffect`.',
  '',
  'React يشغّلها قبل إعادة تشغيل التأثير، وعند إزالة المكوّن من الصفحة.',
  '',
  'متى تحتاجها؟',
  '',
  '- عند إلغاء الاشتراكات أو المؤقتات.',
  '- عند إيقاف طلبات الشبكة التي لم تكتمل.',
  '- عند إزالة مستمعي الأحداث (event listeners).',
].join('\n');

export const arBasic: Fixture = {
  id: 'ar-basic',
  locale: 'ar',
  title: 'عربي · نص وقائمة',
  prompt: 'ما هي دالة التنظيف في useEffect؟',
  reply,
  chunks: textReplyChunks({ messageId: 'msg-ar-basic', text: reply }),
};
