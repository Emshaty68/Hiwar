/**
 * Keeps unfinished markdown at the end of a streaming reply out of view, so raw syntax never
 * flashes (T1.4: "partial markdown doesn't flicker"). Streamdown's remend already repairs most
 * of it (an unclosed `**bold`, a half link, an open fence); this covers what it leaves as typed:
 *
 * - an emphasis marker with nothing after it yet (`هذا **`): dropped until its text arrives;
 * - a closed `[text]` whose `(url)` hasn't started: the `]` is dropped, so remend shows it as a
 *   link in progress, as it does for `[text`, instead of brackets;
 * - citations (T2.3): a complete `[1]` stays, so it is a marker at once, and an unfinished one
 *   (`[`, `[1`) is dropped until its `]` arrives, instead of showing as a link in progress. A link
 *   written as `[1](url)` shows as a citation until its `(` arrives;
 * - a table whose delimiter row isn't complete (rows starting with `|`, as models write them):
 *   held back, instead of showing the header as `| a | b |` text until the delimiter row turns
 *   it into a table.
 *
 * Only the end of the text changes, never inside code, and the result is always a prefix of the
 * input. `Markdown` runs this on the reply before Streamdown sees it, only while streaming. It
 * isn't a remend handler: custom handlers turn off Streamdown's incremental repair, so it would
 * repair the whole reply again on every update instead of only its unfinished tail.
 */
export function holdBack(text: string): string {
  const lines = text.split('\n');
  if (insideOpenFence(lines)) return text;

  const keep = linesBeforeUnfinishedTable(lines);
  if (keep < lines.length) return lines.slice(0, keep).map((line) => `${line}\n`).join('');

  if (countOf('`', lines.at(-1) ?? '') % 2 === 1) return text; // inside inline code: all literal
  const opener = BARE_OPENER.exec(text);
  if (opener) return text.slice(0, opener.index + opener[1]!.length);
  if (CITATION.test(text)) return text;
  const citationStart = CITATION_START.exec(text);
  if (citationStart) return text.slice(0, citationStart.index);
  if (CLOSED_BRACKET.test(text)) return text.slice(0, -1);
  return text;
}

/** An emphasis or strikethrough marker that opens (after a space or at the start) with nothing after it. */
const BARE_OPENER = /(^|[\s([{"'«])[*_~]{1,3}$/;
/** A citation marker at the very end, as rehype-citations reads them: `[1]`–`[99]`, `[١]`. */
const CITATION = /(?<!!)\[[1-9١-٩][0-9٠-٩]?\]$/;
/** What may still become one: `[`, `[1`, `[12`. */
const CITATION_START = /(?<!!)\[(?:[1-9١-٩][0-9٠-٩]?)?$/;
/** `[text]` or `![alt]` at the very end, its `(url)` not started. */
const CLOSED_BRACKET = /!?\[[^[\]\n]*\]$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const TABLE_ROW = /^ {0,3}\|/;
const DELIMITER_ROW = /^[\s|:-]*$/;
const DELIMITER_CELL = /^\s*:?-+:?\s*$/;

function insideOpenFence(lines: readonly string[]): boolean {
  let open: string | undefined;
  for (const line of lines) {
    const fence = FENCE.exec(line);
    if (!fence) continue;
    const [, marker, rest] = fence as unknown as [string, string, string];
    if (open === undefined) open = marker;
    else if (marker[0] === open[0] && marker.length >= open.length && rest.trim() === '') open = undefined;
  }
  return open !== undefined;
}

/**
 * When the text ends in a table that isn't a table yet (no complete delimiter row), the index of
 * its first line; otherwise `lines.length`. GFM needs a delimiter row with a cell per header cell.
 */
function linesBeforeUnfinishedTable(lines: readonly string[]): number {
  // A final empty line is the next row starting, still part of the table.
  const end = lines.at(-1) === '' ? lines.length - 1 : lines.length;
  let start = end;
  while (start > 0 && TABLE_ROW.test(lines[start - 1]!)) start--;
  if (start === end) return lines.length;

  const delimiter = start + 1 < end ? lines[start + 1]! : '';
  if (!DELIMITER_ROW.test(delimiter)) return lines.length; // lines that merely start with "|"
  const header = cellsOf(lines[start]!);
  const cells = cellsOf(delimiter);
  const complete =
    header.length > 0 && cells.length >= header.length && cells.every((cell) => DELIMITER_CELL.test(cell));
  return complete ? lines.length : start;
}

function cellsOf(row: string): string[] {
  const inner = row.trim().replace(/^\|/, '').replace(/\|$/, '');
  return inner === '' ? [] : inner.split('|');
}

function countOf(char: string, text: string): number {
  return text.split(char).length - 1;
}
