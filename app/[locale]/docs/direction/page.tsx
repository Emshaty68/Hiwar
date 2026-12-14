import type { Metadata } from 'next';
import { Code } from '../../site-header';
import { A, C, DocTitle, H2, List, NextPage, P } from '../docs-ui';

export const metadata: Metadata = {
  title: 'Direction and languages · Hiwar docs',
  description: 'How Hiwar handles right-to-left and left-to-right layout, and Arabic and English content in the same reply.',
};

export default function DirectionPage() {
  return (
    <>
      <DocTitle lead="Two things have a direction in a chat: the interface around the text, and the text itself. Hiwar handles them separately.">
        Direction and languages
      </DocTitle>

      <H2 id="interface">The interface: HiwarProvider</H2>
      <P>
        <C>HiwarProvider</C> sets the language of the interface: its strings, its direction, and the digits in counts and sizes. <C>Thread</C> and{' '}
        <C>Composer</C> set <C>dir</C> and <C>lang</C> on their own root, so a Hiwar chat is right even inside a page of the other direction. <C>Message</C> and{' '}
        <C>Markdown</C> do not: used on their own in a page of the other direction, put them in an element with the right <C>dir</C> and <C>lang</C>.
      </P>
      <Code>{`<HiwarProvider locale="ar">            {/* right to left, Arabic labels */}
<HiwarProvider locale="en">            {/* left to right, English labels */}
<HiwarProvider locale="ar" numberingSystem="arab">  {/* ٣ ملفات instead of 3 ملفات */}`}</Code>
      <P>
        Layout uses CSS logical properties (<C>ms-</C>, <C>pe-</C>, <C>start</C>, <C>end</C>), so it mirrors with the direction.
      </P>

      <H2 id="content">The content: direction per block</H2>
      <P>
        A reply is not in one language. An Arabic answer quotes an English term, a list mixes both, a table has English column names. Hiwar does not give a reply
        one direction. Each paragraph, heading, list item and quote gets its own <C>dir</C>, decided by the majority of its letters (not only the first one, as{' '}
        <C>dir=&quot;auto&quot;</C> would):
      </P>
      <List>
        <li>An Arabic paragraph in an English reply is right to left, and an English paragraph in an Arabic reply is left to right.</li>
        <li>
          A paragraph that starts with a Latin word but is mostly Arabic (<C>React هو مكتبة…</C>) is right to left, where <C>dir=&quot;auto&quot;</C> would make it
          left to right. The fixture <C>ar-latin-start</C> pins how it looks, and the tests check it in both directions.
        </li>
        <li>
          A table has one direction, so every cell lines up with its column; a cell whose text runs the other way is isolated, so its words keep their order
          without moving to the other edge.
        </li>
        <li>Text with no letters (only digits or symbols) inherits the direction around it.</li>
        <li>
          Code is always left to right: code blocks, header included, in both interface directions (D14), and inline code too.
        </li>
        <li>
          Numbers with Latin units are formatted with <C>Intl</C> or isolated, because <C>الحد 10 MB</C> would otherwise render as <C>MB 10</C>.
        </li>
      </List>
      <P>This happens while the text streams, not after it ends, so a paragraph does not jump from one side to the other when its first letters arrive.</P>

      <H2 id="streaming">Streaming that holds still</H2>
      <P>
        Markdown that has only half arrived is repaired or held back until it is whole: an open code fence closes itself, a table appears once its header row is
        complete, and a link or a citation <C>[1]</C> still being typed waits for its end. Hiwar uses Streamdown for this and adds the hold-back for citations and
        tables.
      </P>

      <H2 id="strings">Strings and announcements</H2>
      <P>
        Every label, button name, status line and screen-reader announcement exists in Arabic and English (<C>components/hiwar/core/strings.ts</C>). The Thread
        announces when a reply ends, with its first sentence, in the interface&apos;s language; the streaming text itself is never announced. To change any string,
        pass your own:
      </P>
      <Code>{`const strings = { assistant: 'مساعد التعلّم' }; // module level, so it is the same object every render

<HiwarProvider locale="ar" strings={strings}>`}</Code>

      <H2 id="see">See it</H2>
      <P>
        The <A href="/ar/demo">Arabic demo</A> and the <A href="/en/demo">English demo</A> have 13 scenarios, including mixed content, a Latin-first Arabic paragraph,
        a table, nested lists and code.
      </P>

      <NextPage current="/en/docs/direction" />
    </>
  );
}
