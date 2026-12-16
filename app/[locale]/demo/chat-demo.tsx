'use client';

import { SparkleIcon } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Locale } from '@/lib/locales';
import { hasPendingApproval } from '@/registry/hiwar/core/approval';
import { useHiwarChat } from '@/registry/hiwar/adapters/ai-sdk/use-hiwar-chat';
import { Composer } from '@/registry/hiwar/ui/composer';
import { HiwarProvider } from '@/registry/hiwar/ui/hiwar-provider';
import { Thread } from '@/registry/hiwar/ui/thread';
import { ThemeSwitch } from '../theme-switch';

/** What the demo needs from a fixture. The reply stays on the server and streams from /api/chat. */
export interface Scenario {
  id: string;
  title: string;
  prompt: string;
  locale: Locale;
}

/** Before each chunk: slow enough to watch a reply stream and to press Stop (about 4 s a reply). */
const REPLY_DELAY_MS = 80;

const copy = {
  ar: {
    title: 'حوار',
    subtitle: 'عرض توضيحي',
    otherLocale: { locale: 'en', name: 'English' },
    newChat: 'محادثة جديدة',
    backToLive: 'العودة إلى المحادثة الحيّة',
    liveIntroTitle: 'اسأل نموذجًا حقيقيًا',
    liveIntro: 'اكتب أي سؤال أو اختر اقتراحًا. تصل رسالتك إلى نموذج من Groq عبر خادم هذا الموقع، والردود قصيرة وللعرض حدود للاستخدام. لا ترسل بيانات شخصية.',
    tryTitle: 'جرّب سؤالًا',
    prompts: [
      'اشرح الفرق بين useEffect و useLayoutEffect باختصار',
      'قارن بين Next.js و Vite في جدول',
      'اكتب دالة TypeScript تنسّق السعر بالعربية، مع شرح قصير',
      'اعطني خطة لتعلّم React على شكل قائمة متداخلة',
      'اكتب فقرة عربية فيها كلمات إنجليزية مثل useState و props',
    ],
    recordedTitle: 'أمثلة مسجّلة لما لا يصنعه نموذج نصي وحده',
    recorded: [
      { id: 'ar-tool', label: 'استدعاء أداة' },
      { id: 'ar-approval', label: 'طلب موافقة' },
      { id: 'ar-citations', label: 'مصادر' },
      { id: 'ar-error', label: 'خطأ مع إعادة المحاولة' },
    ],
    introTitle: 'هذا مثال بردّ مسجّل',
    intro: 'سؤاله جاهز في المربع أدناه: أرسله كما هو أو اكتب سؤالك، وسيأتيك الردّ المسجّل نفسه.',
  },
  en: {
    title: 'Hiwar',
    subtitle: 'Demo',
    otherLocale: { locale: 'ar', name: 'العربية' },
    newChat: 'New chat',
    backToLive: 'Back to live chat',
    liveIntroTitle: 'Ask a real model',
    liveIntro: "Type anything or pick a suggestion. Your message goes to a Groq model through this site's server; replies are short and the demo has usage limits. Don't send personal data.",
    tryTitle: 'Try a question',
    prompts: [
      'Explain useEffect vs useLayoutEffect, briefly',
      'Compare Next.js and Vite in a table',
      'Write a TypeScript function that formats a price in Arabic, with a short explanation',
      'A nested learning plan for React',
      'Write an Arabic paragraph that mixes in English words like useState and props',
    ],
    recordedTitle: "Recorded examples for what a text model alone can't do",
    recorded: [
      { id: 'en-tool-error', label: 'A tool call that fails' },
      { id: 'en-approval', label: 'A request for approval' },
      { id: 'ar-citations', label: 'Sources (Arabic reply)' },
      { id: 'ar-error', label: 'A failed reply with Retry (Arabic)' },
    ],
    introTitle: 'A recorded example',
    intro: 'Its question is ready in the box below: send it as it is or write your own, and you get the same recorded reply.',
  },
} as const;

const chipClass =
  'rounded-full border border-input bg-card px-3 py-1.5 text-start text-[13px] leading-5 outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';
const buttonClass =
  'shrink-0 rounded-full border border-input px-3 py-1 text-[13px] leading-5 font-medium outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

/** Which conversation is on screen: the live model (`scenarioId` is null) or one recorded scenario. `run` restarts it. */
interface Mode {
  scenarioId: string | null;
  /** A recorded scenario picked from a suggestion sends its question at once; one opened by link waits in the box. */
  autoSend: boolean;
  run: number;
}

/**
 * The demo page's client side. It opens on a live Groq conversation (D20) with suggestions: questions
 * for the model, and recorded examples (tool call, approval, sources, error) for what a model without
 * tools can't produce (D9's replay route, /api/chat). A recorded scenario can also be opened by link,
 * `?scenario=<id>`, with its question waiting in the box; the tests and the docs use that.
 */
export function ChatDemo({ locale, scenarios, initialScenario }: { locale: Locale; scenarios: readonly Scenario[]; initialScenario?: string }) {
  const text = copy[locale];
  const [mode, setMode] = useState<Mode>({ scenarioId: initialScenario ?? null, autoSend: false, run: 0 });
  const scenario = scenarios.find((s) => s.id === mode.scenarioId);
  const live = scenario === undefined;
  const restart = (next: Partial<Mode>) => setMode((prev) => ({ scenarioId: null, autoSend: false, ...next, run: prev.run + 1 }));

  return (
    <HiwarProvider locale={locale}>
      {/* h-dvh follows the visible height as a phone's keyboard and toolbars come and go; the side padding keeps the page out of a notch in landscape (both sides, so it reads the same in RTL). */}
      <div className="flex h-dvh flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b bg-card px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:px-6">
          <div className="flex shrink-0 items-center gap-2">
            <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
              <SparkleIcon className="size-4" />
            </span>
            <h1 className="text-base leading-6 font-semibold">
              {/* The kit's name leads back to the home page (R3). */}
              <Link href={`/${locale}`} className="rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                {text.title}
              </Link>
            </h1>
            <p className="text-xs leading-4 text-muted-foreground max-sm:hidden">{text.subtitle}</p>
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => restart({})} className={buttonClass}>
              {live ? text.newChat : text.backToLive}
            </button>
            <Link href={`/${text.otherLocale.locale}/demo`} hrefLang={text.otherLocale.locale} lang={text.otherLocale.locale} className={buttonClass}>
              {text.otherLocale.name}
            </Link>
            <ThemeSwitch locale={locale} />
          </div>
        </header>

        <Conversation
          key={`${mode.scenarioId ?? 'live'}-${mode.run}`}
          scenario={scenario}
          autoSend={mode.autoSend}
          locale={locale}
          onRecorded={(id) => restart({ scenarioId: id, autoSend: true })}
        />
      </div>
    </HiwarProvider>
  );
}

/**
 * One conversation: with the live model (no scenario) or in a recorded scenario. Starting another
 * unmounts it, and useChat stops a reply that is still streaming when its component unmounts (@ai-sdk/react 4).
 * The live model reads text only, so the live conversation has no attachments.
 */
function Conversation({
  scenario,
  autoSend,
  locale,
  onRecorded,
}: {
  scenario: Scenario | undefined;
  autoSend: boolean;
  locale: Locale;
  onRecorded: (scenarioId: string) => void;
}) {
  const text = copy[locale];
  const chat = useHiwarChat({ api: scenario ? `/api/chat?scenario=${scenario.id}&delay=${REPLY_DELAY_MS}` : '/api/live' });

  // A recorded example picked from a suggestion asks its question at once (once: effects run twice in development).
  const sent = useRef(false);
  const { send } = chat;
  useEffect(() => {
    if (!autoSend || !scenario || sent.current) return;
    sent.current = true;
    send(scenario.prompt);
  }, [autoSend, scenario, send]);

  const intro: ReactNode = scenario ? (
    <div className="flex max-w-[68ch] flex-col gap-1">
      <p className="font-semibold">{text.introTitle}</p>
      <p className="text-muted-foreground">{text.intro}</p>
    </div>
  ) : (
    <div className="flex max-w-[68ch] flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="font-semibold">{text.liveIntroTitle}</p>
        <p className="text-muted-foreground">{text.liveIntro}</p>
      </div>
      <section aria-labelledby="try-title" className="flex flex-col gap-2">
        <h2 id="try-title" className="text-[13px] leading-5 font-medium text-muted-foreground">
          {text.tryTitle}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {text.prompts.map((prompt) => (
            <li key={prompt}>
              <button type="button" onClick={() => send(prompt)} className={chipClass}>
                {prompt}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="recorded-title" className="flex flex-col gap-2">
        <h2 id="recorded-title" className="text-[13px] leading-5 font-medium text-muted-foreground">
          {text.recordedTitle}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {text.recorded.map((example) => (
            <li key={example.id}>
              <button type="button" onClick={() => onRecorded(example.id)} className={chipClass}>
                {example.label}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Thread
        messages={chat.messages}
        empty={intro}
        onRetry={chat.retry}
        onApprove={chat.approve}
        onReject={chat.reject}
        onEdit={chat.edit}
        className="flex-1"
      />
      {/* The box stays at the bottom of the visible page; its padding clears a home indicator. */}
      <div className="mx-auto w-full max-w-[calc(720px+3rem)] shrink-0 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6 sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <Composer
          status={chat.status}
          onSend={chat.send}
          onStop={chat.stop}
          awaitingApproval={hasPendingApproval(chat.messages)}
          defaultValue={autoSend ? undefined : scenario?.prompt}
          attachments={scenario !== undefined}
        />
      </div>
    </main>
  );
}
