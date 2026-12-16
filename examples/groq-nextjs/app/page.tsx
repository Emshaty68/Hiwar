'use client';

import { useHiwarChat } from '@/components/hiwar/adapters/ai-sdk/use-hiwar-chat';
import { Composer } from '@/components/hiwar/ui/composer';
import { HiwarProvider } from '@/components/hiwar/ui/hiwar-provider';
import { Thread } from '@/components/hiwar/ui/thread';
import { LOCALE } from '@/lib/config';

const intro = {
  ar: 'اكتب سؤالك. الرد يأتي من نموذج Groq عبر خادمك.',
  en: 'Ask something. The reply comes from a Groq model, through your own server.',
} as const;

export default function Page() {
  // useHiwarChat posts the conversation to this route and turns the stream into Hiwar's message types.
  const chat = useHiwarChat({ api: '/api/chat' });

  return (
    <HiwarProvider locale={LOCALE}>
      <main className="mx-auto flex h-dvh w-full max-w-3xl flex-col">
        <Thread
          messages={chat.messages}
          empty={<p className="text-muted-foreground">{intro[LOCALE]}</p>}
          onRetry={chat.retry}
          onEdit={chat.edit}
          className="flex-1"
        />
        <div className="p-3 sm:p-6">
          <Composer status={chat.status} onSend={chat.send} onStop={chat.stop} />
        </div>
      </main>
    </HiwarProvider>
  );
}
