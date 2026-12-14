import type { Metadata } from 'next';
import { Code } from '../site-header';
import { A, C, DocTitle, H2, List, NextPage, P } from './docs-ui';

export const metadata: Metadata = {
  title: 'Getting started · Hiwar docs',
  description: 'Install Hiwar with the shadcn CLI and render your first Arabic and English chat.',
};

export default function GettingStartedPage() {
  return (
    <>
      <DocTitle lead="Hiwar is a shadcn registry of React components for AI chat. You copy the components into your app with the shadcn CLI and own the code.">
        Getting started
      </DocTitle>

      <H2 id="requirements">Requirements</H2>
      <List>
        <li>React 19 and Tailwind CSS v4.</li>
        <li>
          shadcn/ui set up in the app (a <C>components.json</C>), with the Radix base. React 18, Tailwind v3 and the Base UI or React Aria bases are not
          supported in 0.3.
        </li>
        <li>For streaming replies: the AI SDK 7, or any backend you map into Hiwar&apos;s message types.</li>
      </List>

      <H2 id="install">Install</H2>
      <P>
        In a new app, start with shadcn&apos;s own setup. Add <C>--rtl</C> if the app is in Arabic, so shadcn&apos;s components use logical classes too:
      </P>
      <Code>npx shadcn@latest init --rtl</Code>
      <P>
        Add the Hiwar registry to <C>components.json</C> once:
      </P>
      <Code>{`{
  "registries": {
    "@hiwar": "https://hiwar-mu.vercel.app/r/{name}.json"
  }
}`}</Code>
      <P>Then install what you need by name. This is the usual set: the conversation, the message box and the AI SDK adapter.</P>
      <Code>npx shadcn@latest add @hiwar/thread @hiwar/composer @hiwar/ai-sdk-adapter</Code>
      <P>
        The files land in <C>components/hiwar/core</C>, <C>components/hiwar/ui</C> and <C>components/hiwar/adapters</C>. Every item brings the items and npm packages it
        needs, including <C>@hiwar/theme</C>, which adds Hiwar&apos;s colours and the Tailwind <C>@source</C> lines the Markdown renderer needs. CI installs these three
        items into a fresh Next.js app and builds it on every pull request.
      </P>

      <H2 id="items">What you can install</H2>
      <List>
        <li>
          <C>thread</C>, <C>composer</C>: a whole conversation and its message box. Most apps need only these two and an adapter.
        </li>
        <li>
          <C>message</C>, <C>markdown</C>, <C>citation</C>, <C>tool-call-card</C>, <C>approval-card</C>, <C>attachments</C>, <C>user-message</C>,{' '}
          <C>message-actions</C>: the pieces a Thread is made of, for building your own layout.
        </li>
        <li>
          <C>provider</C> (HiwarProvider), <C>core</C> (types, strings, direction and formatting), <C>theme</C>, <C>text-input</C>, <C>dialog</C>: what the components
          share; they come with them.
        </li>
        <li>
          <C>ai-sdk-adapter</C>: <C>useHiwarChat</C>, the AI SDK&apos;s <C>useChat</C> mapped into Hiwar&apos;s types.
        </li>
      </List>
      <P>
        The full list is <A href="/r/registry.json">registry.json</A>. <A href="/storybook/index.html">Storybook</A> shows every component in Arabic and English, light and
        dark.
      </P>

      <H2 id="setup">Your first chat</H2>
      <P>A page with a conversation and a message box, in Arabic:</P>
      <Code>{`'use client';

import { useHiwarChat } from '@/components/hiwar/adapters/ai-sdk/use-hiwar-chat';
import { hasPendingApproval } from '@/components/hiwar/core/approval';
import { Composer } from '@/components/hiwar/ui/composer';
import { HiwarProvider } from '@/components/hiwar/ui/hiwar-provider';
import { Thread } from '@/components/hiwar/ui/thread';

export default function ChatPage() {
  const chat = useHiwarChat({ api: '/api/chat' });

  return (
    <HiwarProvider locale="ar">
      <main className="flex h-dvh flex-col">
        <Thread
          messages={chat.messages}
          onRetry={chat.retry}
          onApprove={chat.approve}
          onReject={chat.reject}
          onEdit={chat.edit}
          className="flex-1"
        />
        <Composer
          status={chat.status}
          onSend={chat.send}
          onStop={chat.stop}
          awaitingApproval={hasPendingApproval(chat.messages)}
        />
      </main>
    </HiwarProvider>
  );
}`}</Code>
      <P>
        The Thread scrolls inside itself, so give it a height (here <C>flex-1</C> in a full-height column). Every handler is optional: leave out <C>onEdit</C>, for
        example, and messages have no Edit button. The <A href="/en/docs/ai-sdk">AI SDK guide</A> has the server side.
      </P>

      <H2 id="fonts">Fonts</H2>
      <P>
        The kit ships no fonts. Its components use <C>--font-sans</C> and <C>--font-mono</C>, so set those to fonts with Arabic glyphs. The demo uses IBM Plex Sans with
        Noto Sans Arabic, and IBM Plex Mono for code.
      </P>

      <NextPage current="/en/docs" />
    </>
  );
}
