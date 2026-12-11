import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fixtures } from '@/fixtures';
import type { HiwarMessage, HiwarSourcePart } from '../core/types';
import { CitationPreview, SourceList } from './citation';
import { Message } from './message';

/**
 * Citations (T2.3): each `[n]` in a reply is a CitationMarker when the message has source n.
 * Hover, focus or press a marker to see its source (CitationPreview); Escape closes it. The
 * sources chip under the reply lists them all (SourceList). The toolbar switches the UI
 * language, direction and theme; titles and passages keep the direction of their own text.
 */
const sources: HiwarSourcePart[] = [
  {
    type: 'source',
    index: 1,
    id: 'src-1',
    title: 'useEffect – React',
    url: 'https://react.dev/reference/react/useEffect',
    snippet: 'The cleanup runs before the effect runs again, and once more when the component is removed.',
  },
  {
    type: 'source',
    index: 2,
    id: 'src-2',
    title: 'الدرس 4: التأثيرات الجانبية',
    url: 'https://example.com/lessons/4#2',
    snippet: 'أوقف المؤقتات وألغِ الاشتراكات في دالة التنظيف، حتى لا تعمل بعد إزالة المكوّن.',
    locator: 'الفقرة 2',
  },
];

const reply = (text: string): HiwarMessage => ({
  id: 'a-citations',
  role: 'assistant',
  status: 'complete',
  parts: [...sources, { type: 'text', text }],
});

const meta = {
  title: 'Hiwar/Citation',
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** The ar-citations reply: four markers in the text, the sources chip under it. */
export const InAReply: Story = { render: () => <Message message={reply(fixtures['ar-citations'].reply)} /> };

/** The same sources cited in English. */
export const InAnEnglishReply: Story = {
  render: () => (
    <Message
      message={reply(
        'The cleanup function runs before every new run of the effect [1], and one last time when the component unmounts [1][2]. That makes it the place to stop timers and cancel subscriptions [2].',
      )}
    />
  ),
};

/**
 * The preview on its own, as in the Figma: a source with a passage and a locator, an English one,
 * and a document without a web address, which has no link.
 */
export const Previews: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-6">
      <CitationPreview source={sources[1]!} />
      <CitationPreview source={sources[0]!} />
      <CitationPreview source={{ type: 'source', index: 3, id: 'doc-1', title: 'دليل الفريق الداخلي.pdf', locator: 'ص 12' }} />
    </div>
  ),
};

/** The chip and, once pressed, the list behind it; the third source has no web address. */
export const Sources: Story = {
  render: () => (
    <SourceList
      sources={[...sources, { type: 'source', index: 3, id: 'doc-1', title: 'دليل الفريق الداخلي.pdf', locator: 'ص 12' }]}
    />
  ),
};
