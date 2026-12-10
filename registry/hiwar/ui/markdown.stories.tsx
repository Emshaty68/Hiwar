import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fixtures } from '@/fixtures';
import { createStrings } from '../core/strings';
import type { Locale } from '../core/types';
import { Markdown } from './markdown';

/**
 * Markdown (T1.4): Streamdown set up for Arabic and English. Use the toolbar to switch
 * language, direction and theme; every paragraph, list item and table keeps the direction
 * of its own text whatever the page direction is.
 */
const stringsFor = (locale: unknown) => createStrings((locale === 'en' ? 'en' : 'ar') satisfies Locale);

const meta = {
  title: 'Hiwar/Markdown',
  component: Markdown,
  args: { children: '', strings: createStrings('ar'), streaming: false },
  argTypes: { strings: { table: { disable: true } }, children: { control: 'text' } },
  render: (args, { globals }) => <Markdown {...args} strings={stringsFor(globals.locale)} />,
} satisfies Meta<typeof Markdown>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ArabicBasic: Story = { args: { children: fixtures['ar-basic'].reply } };

export const EnglishBasic: Story = { args: { children: fixtures['en-basic'].reply } };

export const ArabicCode: Story = { args: { children: fixtures['ar-code'].reply } };

/** Each item takes its own direction, nested ones too (A1). */
export const MixedList: Story = {
  args: {
    children: [
      '- التثبيت عبر pnpm',
      '- Configure `components.json` with rtl enabled',
      '- اختبر المكوّن في Strict Mode',
      '  - nested English item',
      '  - عنصر متداخل بالعربية',
      '- مثال بالكود:',
      '  ```ts',
      '  const id = setInterval(tick, 1000); // مؤقت',
      '  ```',
    ].join('\n'),
  },
};

/**
 * One direction for the whole table and every cell on the same edge of its column (A2).
 * The English sentence keeps its full stop at its end, and the Latin-first Arabic cell
 * reads right to left (majority rule).
 */
export const Table: Story = {
  args: {
    children: [
      '| مصفوفة الاعتماديات | متى يعمل التنظيف؟ |',
      '|---|---|',
      '| بدون مصفوفة | بعد كل عرض |',
      '| `[]` | عند الإزالة فقط |',
      '| `[userId]` | When userId changes, and on unmount. |',
      '| `[a, b]` | React يعيد تشغيله عند تغيّر a أو b |',
    ].join('\n'),
  },
};

/** External links ask first (A5); learn2ux.com is trusted and opens directly. Images never load (A4). */
export const LinksAndImages: Story = {
  args: {
    trustedLinkHosts: ['learn2ux.com'],
    children: [
      'روابط: [موقع خارجي](https://example.com/article) و [درس موثوق](https://learn2ux.com/lessons/4) و [رابط خطير](javascript:alert(1)).',
      '',
      'صورة خارجية: ![tracking pixel](https://example.com/pixel.png)',
      '',
      'HTML from a model: <b>bold</b> <script>alert(1)</script> <img src="https://example.com/x.png" onerror="alert(1)">',
    ].join('\n'),
  },
};

const midStreamSource =
  '## مثال\n\nهذا **نص عريض** ورابط [الدرس](https://learn2ux.com/lessons/4).\n\n| الحالة | النتيجة |\n|---|---|\n| `[]` | عند الإزالة |\n\n```ts\nconst id = setInterval(tick, 1000);\n```\n';
const cuts = [
  ['Cut right after an opening **', 'هذا **'],
  ['Cut inside **bold**', '**نص ع'],
  ['Cut after [text], before its URL', '[الدرس]'],
  ['Cut inside a link URL', '](https://learn2u'],
  ['Cut before the delimiter row of a table', '| النتيجة |'],
  ['Cut halfway through a table row', '| `[]` | عند'],
  ['Cut inside an open code fence', 'setInterval(ti'],
] as const;

/** A reply cut at awkward points while streaming: no raw markdown (`**`, `[`, `](`, `|`, fences) should show. */
export const MidStream: Story = {
  args: { streaming: true },
  render: (args, { globals }) => (
    <div className="space-y-6">
      {cuts.map(([label, marker]) => (
        <section key={label} className="rounded-lg border p-3">
          <h3 className="mb-2 font-mono text-xs text-muted-foreground" dir="ltr">
            {label}
          </h3>
          <Markdown {...args} strings={stringsFor(globals.locale)}>
            {midStreamSource.slice(0, midStreamSource.indexOf(marker) + marker.length)}
          </Markdown>
        </section>
      ))}
    </div>
  ),
};
