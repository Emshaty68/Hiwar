import type { Dir } from './types';

/**
 * Text direction by majority of strong letters (docs/ARCHITECTURE.md §5, spike T0.2).
 *
 * HTML's `dir="auto"` uses the *first* strong character, so "React هي مكتبة…" comes out
 * LTR. Here every letter counts: the script with more letters wins, and a tie goes to the
 * first letter. Code, URLs, link targets and HTML tags are not prose, so they're removed first.
 * Same rule as Streamdown's `dir="auto"`, so what you type (composer) matches what you read.
 */

/** Right-to-left scripts: Hebrew, Arabic (all blocks), Syriac, Thaana, NKo, Samaritan, Mandaic, plus astral RTL blocks. */
const RTL_LETTER = /[֐-ࣿיִ-﷿ﹰ-ﻼ\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;
/** Only letters are "strong". Digits, marks (e.g. Arabic diacritics), punctuation and emoji don't vote. */
const LETTER = /\p{L}/u;

const NOT_PROSE: RegExp[] = [
  /```[\s\S]*?(?:```|$)/g, // fenced code, including a fence still open while streaming
  /~~~[\s\S]*?(?:~~~|$)/g,
  /`[^`\n]*`/g, // inline code
  /\]\([^)]*\)/g, // markdown link targets: [text](target)
  /<[^>\n]+>/g, // HTML tags
  /\b(?:https?:\/\/|www\.)[^\s<>()]+/gi, // bare URLs
  /[\w.+-]+@[\w-]+\.[\w.-]+/g, // email addresses
];

function proseOnly(text: string): string {
  return NOT_PROSE.reduce((s, pattern) => s.replace(pattern, ' '), text);
}

/**
 * Direction of the prose in `text`, or `undefined` when it has no letters at all
 * (only digits, symbols or code). Callers that set a `dir` attribute use this to leave
 * such elements alone, so they inherit their direction instead of being forced to LTR.
 */
export function strongDirection(text: string): Dir | undefined {
  let rtl = 0;
  let ltr = 0;
  let first: Dir | undefined;

  for (const ch of proseOnly(text)) {
    if (!LETTER.test(ch)) continue;
    const dir: Dir = RTL_LETTER.test(ch) ? 'rtl' : 'ltr';
    if (dir === 'rtl') rtl++;
    else ltr++;
    first ??= dir;
  }

  if (rtl === ltr) return first;
  return rtl > ltr ? 'rtl' : 'ltr';
}

export function detectDirection(text: string, fallback: Dir = 'ltr'): Dir {
  return strongDirection(text) ?? fallback;
}
