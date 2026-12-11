import { textReplyChunks } from './build';
import type { Fixture } from './types';

// An Arabic table with English names, numbers, a cell that starts with an English word and
// one that is all English: the table is RTL, every cell sits on the same edge of its column,
// and the English cell keeps its own word order (A2).
const reply = [
  'هذه دروس الوحدة الثانية:',
  '',
  '| الدرس | المدة | المستوى |',
  '| --- | --- | --- |',
  '| مقدمة في React | 12 دقيقة | مبتدئ |',
  '| useEffect بالتفصيل | 25 دقيقة | متوسط |',
  '| Server Components | 18 دقيقة | متقدم |',
  '',
  'المجموع 55 دقيقة.',
].join('\n');

export const arTable: Fixture = {
  id: 'ar-table',
  locale: 'ar',
  title: 'عربي · جدول',
  prompt: 'ما دروس الوحدة الثانية، وكم مدة كل درس؟',
  reply,
  chunks: textReplyChunks({ messageId: 'msg-ar-table', text: reply }),
};
