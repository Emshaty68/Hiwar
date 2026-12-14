import type { ReactNode } from 'react';
import { C, type Prop } from '../../docs-ui';

export interface ComponentDoc {
  title: string;
  /** The registry item to install. */
  item: string;
  /** Where the file lands in your app. */
  importPath: string;
  lead: string;
  usage: string;
  props: readonly Prop[];
  notes: readonly ReactNode[];
  /** A Storybook story to look at. */
  story: string;
}

const onApproveRows: readonly Prop[] = [
  ['onApprove', '(approvalId: string) => void', '—', 'Approve a tool call that waits for a person, e.g. chat.approve. Approve and Reject show only when both handlers are given, in the latest reply, once it has ended.'],
  ['onReject', '(approvalId: string, reason?: string) => void', '—', 'Reject it, e.g. chat.reject.'],
];

export const componentDocs = {
  thread: {
    title: 'Thread',
    item: 'thread',
    importPath: '@/components/hiwar/ui/thread',
    lead: 'The whole conversation: every message, scrolling that follows a streaming reply, "Jump to latest", and an announcement for screen readers when a reply ends.',
    usage: `<Thread
  messages={chat.messages}
  empty={<p>Ask anything.</p>}
  onRetry={chat.retry}
  onApprove={chat.approve}
  onReject={chat.reject}
  onEdit={chat.edit}
  className="flex-1"
/>`,
    props: [
      ['messages', 'readonly HiwarMessage[]', 'required', 'The conversation, e.g. chat.messages.'],
      ['empty', 'ReactNode', '—', 'Shown while there are no messages: a greeting or suggested questions.'],
      ['assistantName', 'string', 'the assistant string', 'Name above assistant replies ("المساعد" / "Assistant").'],
      ['trustedLinkHosts', 'readonly string[]', '[]', 'Links to these hosts and their subdomains open without the confirmation dialog.'],
      ['onRetry', '(messageId: string) => void', '—', 'Ask for a reply again, e.g. chat.retry. Retry shows under the latest reply once it has finished, stopped or failed.'],
      ...onApproveRows,
      ['onEdit', '(messageId: string, text: string) => void', '—', 'Edit a sent message and ask again, e.g. chat.edit. The Edit button shows only while no reply is streaming.'],
      ['className', 'string', '—', 'The Thread scrolls inside itself: give it a height, e.g. flex-1 in a full-height column.'],
    ],
    notes: [
      <>The conversation is a focusable region with a name, so keyboard users can scroll it.</>,
      <>When a reply ends, a polite live region says so with the reply&apos;s first sentence. The streaming text itself is never announced.</>,
      <>It follows the newest text only while you are at the bottom; scroll up and it stays where you are, with a &quot;Jump to latest&quot; button.</>,
    ],
    story: 'hiwar-thread--conversation',
  },
  composer: {
    title: 'Composer',
    item: 'composer',
    importPath: '@/components/hiwar/ui/composer',
    lead: 'The message box: it grows with the text, sends with Enter (or only with Send on a touch screen), turns Send into Stop while a reply streams, and can take files.',
    usage: `<Composer
  status={chat.status}
  onSend={chat.send}
  onStop={chat.stop}
  awaitingApproval={hasPendingApproval(chat.messages)}
  attachments
/>`,
    props: [
      ['status', "'idle' | 'streaming' | 'error'", 'required', 'chat.status. While streaming, Send becomes Stop and Enter does not send.'],
      ['onSend', '(text: string, files?: File[]) => void', 'required', 'Gets the trimmed text and the files that passed their checks; the box then empties itself.'],
      ['onStop', '() => void', 'required', 'Stops the reply that is streaming.'],
      ['attachments', 'boolean | Partial<AttachmentRules>', 'false', 'Turns on files by picker, paste and drag-and-drop. true: images, PDF and text, 4 MB each, 5 files. Uploading is your app’s job.'],
      ['enterToSend', "'auto' | boolean", "'auto'", 'Whether Enter sends. auto: yes, except on a touch screen, where Enter adds a line. Ctrl+Enter or Cmd+Enter always sends.'],
      ['awaitingApproval', 'boolean', 'false', 'An approval request waits (hasPendingApproval(messages)). Typing still works; Send is held and a line says why.'],
      ['defaultValue', 'string', '—', 'Text in the box when it first renders.'],
      ['placeholder', 'string', 'the composerPlaceholder string', 'Also the box’s accessible name.'],
      ['autoFocus', 'boolean', 'false', 'Focus the box on mount.'],
      ['className', 'string', '—', ''],
    ],
    notes: [
      <>A file that is turned away (type, size or count) stays as a red chip with its reason until it is removed, and is never sent.</>,
      <>Sizes are formatted with <C>Intl</C> in the interface&apos;s language and digits.</>,
    ],
    story: 'hiwar-composer--empty',
  },
  'hiwar-provider': {
    title: 'HiwarProvider',
    item: 'provider',
    importPath: '@/components/hiwar/ui/hiwar-provider',
    lead: 'Language settings for every Hiwar component below it: the interface language, its direction, its strings and its digits.',
    usage: `<HiwarProvider locale="ar" numberingSystem="latn">
  {children}
</HiwarProvider>`,
    props: [
      ['locale', "'ar' | 'en'", 'required', 'The interface language.'],
      ['dir', "'rtl' | 'ltr'", 'from locale', 'Direction of the interface: rtl for Arabic, ltr for English, unless you set it.'],
      ['numberingSystem', "'latn' | 'arab'", "'latn'", 'Digits in counts and sizes: 0–9 or ٠–٩.'],
      ['strings', 'Partial<HiwarStrings>', '—', 'Your own text for any interface string. Pass a stable object (module level or memoised).'],
      ['children', 'ReactNode', 'required', ''],
    ],
    notes: [
      <>Thread and Composer set <C>dir</C> and <C>lang</C> on their own root, so they are right even inside a page of the other direction. Message and Markdown inherit theirs: on their own, put them in an element with the right <C>dir</C>.</>,
      <>It also sets the direction for Radix primitives (dialogs, popovers) below it.</>,
    ],
    story: 'hiwar-thread--conversation',
  },
  message: {
    title: 'Message',
    item: 'message',
    importPath: '@/components/hiwar/ui/message',
    lead: "One message. The user's message is a bubble on the end side; an assistant reply is a document with its text, sources, tool calls, approvals and actions, in the order they came.",
    usage: `{chat.messages.map((message) => (
  <Message key={message.id} message={message} onRetry={chat.retry} />
))}`,
    props: [
      ['message', 'HiwarMessage', 'required', 'The message to show.'],
      ['assistantName', 'string', 'the assistant string', 'Name above an assistant reply.'],
      ['trustedLinkHosts', 'readonly string[]', '[]', 'Links to these hosts open without the confirmation dialog.'],
      ['onRetry', '(messageId: string) => void', '—', 'Retry shows under the reply only when this is given.'],
      ...onApproveRows,
      ['onEdit', '(messageId: string, text: string) => void', '—', 'Gives a user message an Edit button.'],
      ['className', 'string', '—', ''],
    ],
    notes: [
      <>Use Message when you build your own layout; Thread already renders one per message. Message takes its direction from the element around it, not from HiwarProvider.</>,
      <>A reply that was stopped or failed says so under its text. A failed tool call shows its error with Retry.</>,
      <>Links in a reply open a confirmation that shows where they go; source links show their address and open directly (D16).</>,
    ],
    story: 'hiwar-message--reply',
  },
  markdown: {
    title: 'Markdown',
    item: 'markdown',
    importPath: '@/components/hiwar/ui/markdown',
    lead: "The renderer behind every reply: Streamdown, set up for Arabic and English, with direction per block, held-back half tables and citations, code that stays left to right, and copy buttons with Arabic labels.",
    usage: `import { createStrings } from '@/components/hiwar/core/strings';

const strings = createStrings('ar');

<Markdown strings={strings} streaming={isStreaming} sources={sources}>
  {text}
</Markdown>`,
    props: [
      ['children', 'string', 'required', 'The markdown. May be partial while streaming.'],
      ['strings', 'HiwarStrings', 'required', 'Interface strings, from createStrings(locale).'],
      ['streaming', 'boolean', 'false', 'True while the reply is still arriving: unfinished markdown is repaired or held back, and copy buttons wait.'],
      ['sources', 'readonly HiwarSourcePart[]', '—', 'Each [n] in the text whose source n is here becomes a citation marker with a preview. Needs a HiwarProvider above.'],
      ['trustedLinkHosts', 'readonly string[]', '[]', 'Links to these hosts open without the confirmation dialog. Same-origin links always do.'],
      ['className', 'string', '—', ''],
    ],
    notes: [
      <>A link the sanitizer blocks (for example <C>javascript:</C>) shows as its text with a &quot;blocked&quot; label in the interface&apos;s language.</>,
      <>Use it on its own to render any markdown that may mix Arabic and English, streaming or not.</>,
    ],
    story: 'hiwar-markdown--mixed-list',
  },
} satisfies Record<string, ComponentDoc>;

export type ComponentSlug = keyof typeof componentDocs;
