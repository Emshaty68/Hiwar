import { safeHref } from './safe-href';
import type { HiwarStrings } from './strings';
import type { HiwarPart, HiwarSourcePart } from './types';

/**
 * What Copy puts on the clipboard for a reply (T2.4): its markdown as written, text parts apart
 * by a blank line, then its sources, numbered as the `[n]` markers in the text. Markdown keeps
 * code blocks, tables and links whole in apps that read it, and still reads as text elsewhere.
 *
 * A source with an http(s) address is a markdown link; any other source is its title alone,
 * since only http(s) is ever a link (`safeHref`).
 */
export function copyText(parts: readonly HiwarPart[], strings: Pick<HiwarStrings, 'sources'>): string {
  const texts = parts.flatMap((part) => (part.type === 'text' && part.text.trim() ? [trimBlankLines(part.text)] : []));
  const sources = parts.filter((part): part is HiwarSourcePart => part.type === 'source');
  if (sources.length > 0) {
    const list = sources.map((source) => `${source.index}. ${sourceLine(source)}`);
    texts.push([`${strings.sources(sources.length)}:`, ...list].join('\n'));
  }
  return texts.join('\n\n');
}

/** Blank lines before and whitespace after go; the first line keeps its indent (an indented code block). */
function trimBlankLines(text: string): string {
  return text.replace(/^\s*\n/, '').trimEnd();
}

function sourceLine(source: HiwarSourcePart): string {
  const title = source.locator ? `${source.title} · ${source.locator}` : source.title;
  const href = safeHref(source.url);
  if (!href) return title;
  // Brackets would end the link text early; a parenthesis, the address (CommonMark: <…> holds it whole).
  const text = title.replace(/[\\[\]]/g, '\\$&');
  return `[${text}](${/[()]/.test(href) ? `<${href}>` : href})`;
}
