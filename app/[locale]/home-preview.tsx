'use client';

import { dirFor, type Locale } from '@/lib/locales';
import type { HiwarMessage } from '@/registry/hiwar/core/types';
import { HiwarProvider } from '@/registry/hiwar/ui/hiwar-provider';
import { Message } from '@/registry/hiwar/ui/message';

/**
 * A finished conversation from a fixture, drawn by the kit's own Message (R3). It is the real
 * component, not a picture: citations open their previews and code can be copied.
 */
export function HomePreview({ locale, messages }: { locale: Locale; messages: readonly HiwarMessage[] }) {
  return (
    <HiwarProvider locale={locale}>
      {/* Message, unlike Thread, sets no dir of its own, and the page may be the other direction. */}
      <div dir={dirFor(locale)} lang={locale} className="flex flex-col gap-6">
        {messages.map((message) => (
          <Message key={message.id} message={message} />
        ))}
      </div>
    </HiwarProvider>
  );
}
