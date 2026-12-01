import { textReplyChunks } from './build';
import type { Fixture } from './types';

// English prose with inline code, a list, and one Arabic phrase.
const reply = [
  'A cleanup function is the function you return from `useEffect`. React runs it before the effect runs again and when the component unmounts.',
  '',
  'Use it to:',
  '',
  '- clear timers and subscriptions,',
  '- abort network requests that are still in flight,',
  '- remove event listeners.',
  '',
  'In Arabic it is often called دالة التنظيف.',
].join('\n');

export const enBasic: Fixture = {
  id: 'en-basic',
  locale: 'en',
  title: 'English · prose and list',
  prompt: 'What is the cleanup function in useEffect?',
  reply,
  chunks: textReplyChunks({ messageId: 'msg-en-basic', text: reply }),
};
