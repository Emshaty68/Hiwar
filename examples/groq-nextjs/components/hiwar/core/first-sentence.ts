import type { Locale } from './types';

/**
 * The first sentence of a markdown reply, as plain text. The thread's live region announces it
 * with "Reply finished" (AUDIT M11), so a screen reader user hears how the reply starts without
 * the stream being read out token by token.
 *
 * Markup is removed, code blocks and tables are skipped, and a heading or list item counts as a
 * sentence of its own. Over `maxLength` characters, the sentence is cut at a space and gets "…".
 */
export function firstSentence(markdown: string, locale: Locale, maxLength = 160): string {
  const block = firstBlock(markdown);
  return block ? truncate(firstSentenceOf(block, locale), maxLength) : '';
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const TABLE_ROW = /^\s*\|/;
const TABLE_DELIMITER = /^\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const THEMATIC_BREAK = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)\s*$/;
const NOT_PROSE = [TABLE_ROW, TABLE_DELIMITER, THEMATIC_BREAK, SETEXT_UNDERLINE];
const HEADING = /^ {0,3}#{1,6}\s+/;
const LIST_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?/;
const QUOTE = /^ {0,3}(?:>\s?)+/;

/** The first block of prose, with its markup removed: a paragraph, heading or list item. */
function firstBlock(markdown: string): string {
  let fence: string | undefined;
  const block: string[] = [];

  for (const line of markdown.split(/\r?\n/)) {
    const opener = FENCE.exec(line)?.[1];
    if (fence) {
      if (opener && opener[0] === fence[0] && opener.length >= fence.length) fence = undefined;
      continue;
    }
    if (opener) {
      fence = opener;
      if (block.length) break;
      continue;
    }
    // Blank lines, tables and rules end a block; they are never part of one.
    const skipped = line.trim() === '' || NOT_PROSE.some((re) => re.test(line));
    if (skipped) {
      if (block.length) break;
      continue;
    }
    // A heading or list item is a block of its own, even with no blank line around it.
    const startsBlock = HEADING.test(line) || LIST_ITEM.test(line);
    if (startsBlock && block.length) break;
    block.push(line.replace(HEADING, '').replace(QUOTE, '').replace(LIST_ITEM, ''));
    if (HEADING.test(line)) break;
  }
  return stripInline(block.join(' ')).replace(/\s+/g, ' ').trim();
}

function stripInline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // image → its alt text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // link → its text
    .replace(/\s*\[\d+\]/g, '') // citation marker [n]
    .replace(/<\/?[a-z][^>]*>/gi, '') // HTML tags
    .replace(/(`+)(.+?)\1/g, '$2') // inline code → its text
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2') // bold, strikethrough
    .replace(/(^|[^\p{L}\p{N}*])\*(?=\S)(.+?)(?<=\S)\*/gu, '$1$2') // *italic*
    .replace(/(^|[^\p{L}\p{N}_])_(?=\S)(.+?)(?<=\S)_(?![\p{L}\p{N}])/gu, '$1$2'); // _italic_
}

function firstSentenceOf(block: string, locale: Locale): string {
  if (typeof Intl.Segmenter === 'function') {
    for (const { segment } of new Intl.Segmenter(locale, { granularity: 'sentence' }).segment(block)) {
      if (segment.trim()) return segment.trim();
    }
    return '';
  }
  // No Intl.Segmenter (Firefox before 125): end at the first full stop, ! or ? (Arabic ؟ too).
  return /^.*?[.!?؟۔]["'»”)\]]*(?=\s|$)/u.exec(block)?.[0] ?? block;
}

function truncate(text: string, maxLength: number): string {
  const chars = Array.from(text);
  if (chars.length <= maxLength) return text;
  const cut = chars.slice(0, maxLength).join('');
  const space = cut.lastIndexOf(' ');
  return `${(space > maxLength / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
