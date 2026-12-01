import { textReplyChunks } from './build';
import type { Fixture } from './types';

// Arabic prose around a TypeScript code block that contains an Arabic comment.
const reply = [
  'إليك مثالًا يوقف المؤقت عند إزالة المكوّن:',
  '',
  '```tsx',
  'useEffect(() => {',
  '  const id = setInterval(tick, 1000); // مؤقت كل ثانية',
  '  return () => clearInterval(id);',
  '}, []);',
  '```',
  '',
  'بدون `clearInterval` سيستمر المؤقت في العمل حتى بعد إزالة المكوّن.',
].join('\n');

export const arCode: Fixture = {
  id: 'ar-code',
  locale: 'ar',
  title: 'عربي · كتلة كود',
  prompt: 'أرني مثالًا على تنظيف مؤقت في React',
  reply,
  chunks: textReplyChunks({ messageId: 'msg-ar-code', text: reply }),
};
