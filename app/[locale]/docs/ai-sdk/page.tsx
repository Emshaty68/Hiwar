import type { Metadata } from 'next';
import { Code } from '../../site-header';
import { A, C, DocTitle, H2, List, NextPage, P, PropsTable } from '../docs-ui';

export const metadata: Metadata = {
  title: 'AI SDK and other backends · Hiwar docs',
  description: 'Connect Hiwar to the AI SDK with useHiwarChat, or to any other backend through its message types.',
};

export default function AiSdkPage() {
  return (
    <>
      <DocTitle lead="The components take Hiwar's own small message types and import no AI SDK. An adapter turns a chat backend into those types.">
        AI SDK and other backends
      </DocTitle>

      <H2 id="adapter">useHiwarChat</H2>
      <P>
        <C>@hiwar/ai-sdk-adapter</C> wraps the AI SDK&apos;s <C>useChat</C> and returns a <C>HiwarChat</C>: the messages in Hiwar&apos;s types, a status, and the actions
        the components call.
      </P>
      <Code>{`const chat = useHiwarChat({ api: '/api/chat' });

chat.messages   // HiwarMessage[]
chat.status     // 'idle' | 'streaming' | 'error'
chat.send(text, files?)
chat.stop()
chat.retry(messageId?)
chat.edit(messageId, text)
chat.approve(approvalId)
chat.reject(approvalId, reason?)`}</Code>
      <PropsTable
        props={[
          ['api', 'string', "'/api/chat'", 'The chat endpoint. Any backend that sends the AI SDK UI message stream works, not only Next.js route handlers.'],
          ['id', 'string', '—', 'Chat id, to keep separate conversations apart.'],
          ['throttleMs', 'number', '50', 'Minimum milliseconds between re-renders while a reply streams; 0 renders every chunk.'],
        ]}
      />
      <P>
        A reply that was stopped or failed keeps that status, and Retry asks for it again. An empty reply that failed before its first word still shows, as failed.
      </P>

      <H2 id="route">The route</H2>
      <P>A Next.js route handler with the AI SDK 7. Use any model the AI SDK supports:</P>
      <Code>{`// app/api/chat/route.ts
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from 'ai';

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const result = streamText({
    model: yourModel,
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    // originalMessages: a reply that goes on after an approval continues in the same message.
    stream: toUIMessageStream({ stream: result.stream, originalMessages: messages }),
  });
}`}</Code>
      <P>What the components show comes from the parts of the stream:</P>
      <List>
        <li>Text parts become the reply, rendered as markdown with direction per block.</li>
        <li>
          <C>source-url</C> parts become numbered sources: a <C>[1]</C> in the text turns into a citation marker with a preview, and the sources are listed under the
          reply.
        </li>
        <li>Tool parts become tool-call cards (running, done, failed), and a tool that needs approval becomes an approval card.</li>
        <li>An error ends the reply as failed, with Retry.</li>
      </List>

      <H2 id="approvals">Approvals</H2>
      <P>
        A tool set to <C>&apos;user-approval&apos;</C> in <C>streamText</C>&apos;s <C>toolApproval</C> option sends an approval request instead of running. Thread shows it with Approve and Reject when you pass <C>onApprove</C> and <C>onReject</C>,
        and Composer holds Send while it waits (<C>awaitingApproval</C>). After the answer, <C>useHiwarChat</C> sends the conversation back and the reply goes on in the
        same message; that is what <C>originalMessages</C> in the route is for.
      </P>

      <H2 id="other-backends">Other backends</H2>
      <P>
        <C>useHiwarChat</C> needs a backend that speaks the AI SDK&apos;s UI message stream (Server-Sent Events), which a NestJS or Express server can send too. For
        anything else, write a small hook that returns a <C>HiwarChat</C>: the components need nothing more. The types are in{' '}
        <C>components/hiwar/core/types.ts</C>:
      </P>
      <Code>{`interface HiwarMessage {
  id: string;
  role: 'user' | 'assistant';
  status: 'streaming' | 'complete' | 'stopped' | 'error';
  parts: (HiwarTextPart | HiwarToolPart | HiwarSourcePart | HiwarFilePart)[];
  error?: { message: string; retryable: boolean };
}`}</Code>
      <P>
        ARCHITECTURE §6 in the <A href="https://github.com/Mohamedkhaled68/Hiwar/blob/main/docs/ARCHITECTURE.md">repository</A> describes a generic SSE adapter; it is
        designed, not built.
      </P>

      <NextPage current="/en/docs/ai-sdk" />
    </>
  );
}
