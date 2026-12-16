'use client';

import { ChevronDownIcon, SparkleIcon } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useId, useState } from 'react';
import type { Locale } from '@/lib/locales';
import { hasPendingApproval } from '@/registry/hiwar/core/approval';
import { useHiwarChat } from '@/registry/hiwar/adapters/ai-sdk/use-hiwar-chat';
import { Composer } from '@/registry/hiwar/ui/composer';
import { HiwarProvider } from '@/registry/hiwar/ui/hiwar-provider';
import { Thread } from '@/registry/hiwar/ui/thread';
import { ThemeSwitch } from '../theme-switch';

/** What the picker needs from a fixture. The reply stays on the server and streams from /api/chat. */
export interface Scenario {
  id: string;
  title: string;
  prompt: string;
  locale: Locale;
}

/** Before each chunk: slow enough to watch a reply stream and to press Stop (about 4 s a reply). */
const REPLY_DELAY_MS = 80;

/** The picker's entry for a real model (Groq, through /api/live). Every other entry is a recorded scenario. */
const LIVE_ID = 'live';

const copy = {
  ar: {
    title: 'حوار',
    subtitle: 'عرض توضيحي',
    scenario: 'السيناريو',
    scenarioHint: 'تغيير السيناريو يبدأ محادثة جديدة.',
    otherLocale: { locale: 'en', name: 'English' },
    live: 'مباشر · Groq',
    liveIntroTitle: 'ردّ حيّ من نموذج Groq',
    liveIntro: 'اكتب أي سؤال. تصل رسالتك إلى نموذج من Groq عبر خادم هذا الموقع، والردود قصيرة وللعرض حدود للاستخدام. لا ترسل بيانات شخصية.',
    introTitle: 'هذا عرض بردود مسجّلة',
    intro: 'أي سؤال تكتبه يُعيد رد السيناريو المختار. سؤاله جاهز في المربع أدناه: أرسله كما هو أو اكتب سؤالك.',
  },
  en: {
    title: 'Hiwar',
    subtitle: 'Demo',
    scenario: 'Scenario',
    scenarioHint: 'Changing the scenario starts a new conversation.',
    otherLocale: { locale: 'ar', name: 'العربية' },
    live: 'Live · Groq',
    liveIntroTitle: 'A live reply from a Groq model',
    liveIntro: "Ask anything. Your message goes to a Groq model through this site's server; replies are short and the demo has usage limits. Don't send personal data.",
    introTitle: 'A demo with recorded replies',
    intro: "Whatever you ask, you get the chosen scenario's reply. Its question is ready in the box below: send it as it is or write your own.",
  },
} as const;

/**
 * The demo page's client side (T1.7, moved to /{locale}/demo in R3): a header with the scenario picker and the language switch,
 * then one conversation on the replay route (D9). Each scenario is its own conversation.
 */
export function ChatDemo({ locale, scenarios }: { locale: Locale; scenarios: readonly Scenario[] }) {
  const text = copy[locale];
  const [scenarioId, setScenarioId] = useState(() => (scenarios.find((s) => s.locale === locale) ?? scenarios[0])!.id);
  const scenario = scenarios.find((s) => s.id === scenarioId); // none: the live entry
  const pickerId = useId();
  const hintId = useId();

  return (
    <HiwarProvider locale={locale}>
      {/* h-dvh follows the visible height as a phone's keyboard and toolbars come and go; the side padding keeps the page out of a notch in landscape (both sides, so it reads the same in RTL). */}
      <div className="flex h-dvh flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
        {/* Below 360 px the scenario picker drops to a row of its own, so its title isn't cut short (T1.7). */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b bg-card px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 max-[359px]:flex-wrap max-[359px]:gap-y-3 sm:px-6">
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

          <div className="flex min-w-0 items-center gap-3 max-[359px]:contents">
            <label htmlFor={pickerId} className="text-[13px] leading-5 font-medium text-muted-foreground max-sm:sr-only">
              {text.scenario}
            </label>
            <div className="relative min-w-0 max-[359px]:order-last max-[359px]:w-full">
              <select
                id={pickerId}
                aria-describedby={hintId}
                value={scenarioId}
                onChange={(event) => setScenarioId(event.target.value)}
                className="w-full max-w-60 appearance-none max-[359px]:max-w-none truncate rounded-full border border-input bg-card py-1 ps-3 pe-8 text-[13px] leading-5 font-medium outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value={LIVE_ID} lang={locale}>
                  {text.live}
                </option>
                {scenarios.map((s) => (
                  <option key={s.id} value={s.id} lang={s.locale}>
                    {s.title}
                  </option>
                ))}
              </select>
              <ChevronDownIcon
                aria-hidden
                className="pointer-events-none absolute end-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>
            <p id={hintId} hidden>
              {text.scenarioHint}
            </p>
            <Link
              href={`/${text.otherLocale.locale}/demo`}
              hrefLang={text.otherLocale.locale}
              lang={text.otherLocale.locale}
              className="shrink-0 rounded-full border border-input px-3 py-1 text-[13px] leading-5 font-medium outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {text.otherLocale.name}
            </Link>
            <ThemeSwitch locale={locale} />
          </div>
        </header>

        <Conversation
          key={scenarioId}
          scenario={scenario}
          intro={
            <div className="flex max-w-[68ch] flex-col gap-1">
              <p className="font-semibold">{scenario ? text.introTitle : text.liveIntroTitle}</p>
              <p className="text-muted-foreground">{scenario ? text.intro : text.liveIntro}</p>
            </div>
          }
        />
      </div>
    </HiwarProvider>
  );
}

/**
 * One conversation: in a recorded scenario, or (no scenario) with the live model. Picking another entry
 * unmounts it, and useChat stops a reply that is still streaming when its component unmounts (@ai-sdk/react 4).
 * The live model reads text only, so the live conversation has no attachments.
 */
function Conversation({ scenario, intro }: { scenario: Scenario | undefined; intro: ReactNode }) {
  const chat = useHiwarChat({ api: scenario ? `/api/chat?scenario=${scenario.id}&delay=${REPLY_DELAY_MS}` : '/api/live' });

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
          defaultValue={scenario?.prompt}
          attachments={scenario !== undefined}
        />
      </div>
    </main>
  );
}
