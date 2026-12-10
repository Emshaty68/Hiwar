import { describe, expect, it } from 'vitest';
import { detectDirection, strongDirection } from './direction';

describe('strongDirection', () => {
  it.each([
    ['Arabic prose', 'دالة التنظيف', 'rtl'],
    ['English prose', 'cleanup function', 'ltr'],
    ['Latin-first Arabic', 'React هي مكتبة', 'rtl'],
  ] as const)('%s → %s', (_case, text, expected) => {
    expect(strongDirection(text)).toBe(expected);
  });

  it.each([
    ['empty', ''],
    ['digits', '2026 ١٠'],
    ['symbols', '!!! 🙂 —'],
    ['code only', '`items[1]`'],
  ])('is undefined without letters: %s', (_case, text) => {
    expect(strongDirection(text)).toBeUndefined();
  });
});

describe('detectDirection', () => {
  it.each([
    // [case, text, expected]
    ['pure Arabic', 'دالة التنظيف تعمل قبل إعادة التشغيل', 'rtl'],
    ['pure English', 'The cleanup runs before the effect re-runs', 'ltr'],
    ['Arabic that starts with a Latin word (dir="auto" gets this wrong)', 'React هي مكتبة لبناء واجهات المستخدم', 'rtl'],
    ['English with a few Arabic words', 'Use useState مع React for local state', 'ltr'],
    ['English with one Arabic word', 'The Arabic word for dialogue is حوار', 'ltr'],
    ['Arabic with long inline code', 'استخدم `someVeryLongFunctionNameForCleanup()` هنا', 'rtl'],
    ['Arabic followed by a long English code block', 'المثال:\n```ts\nconst subscription = createSubscription(source);\nreturn () => subscription.unsubscribe();\n```', 'rtl'],
    ['Arabic with a code fence still open while streaming', 'المثال التالي:\n```ts\nconst subscription = createSubscriptionFromSource', 'rtl'],
    ['Arabic with a long URL', 'راجع https://learn2ux.com/lessons/usability-heuristics-and-feedback', 'rtl'],
    ['Arabic markdown link with an English target', '[الدرس الرابع](https://example.com/lessons/visibility-of-system-status)', 'rtl'],
    ['Arabic with an email address', 'راسلنا على support.team@learn2ux.com للمساعدة', 'rtl'],
    ['Arabic inside HTML tags', '<strong class="font-semibold">نص عريض</strong>', 'rtl'],
    ['list item: English with inline code', 'Configure `components.json` with rtl enabled', 'ltr'],
    ['Hebrew', 'שלום עולם', 'rtl'],
    ['Persian', 'سلام دنیا، حال شما چطور است', 'rtl'],
    ['Arabic with Arabic-Indic digits', 'الحد ١٠ ميغابايت', 'rtl'],
    ['Arabic with heavy diacritics (marks don’t vote)', 'مُكَوِّنٌ صَغِيرٌ', 'rtl'],
    ['tie: Latin letter first', 'abc ابت', 'ltr'],
    ['tie: Arabic letter first', 'ابت abc', 'rtl'],
  ] as const)('%s', (_case, text, expected) => {
    expect(detectDirection(text)).toBe(expected);
  });

  it.each([
    ['empty string', ''],
    ['digits only', '2026 1234'],
    ['punctuation and emoji only', '!!! 🙂 ...'],
    ['code only', '`npm install` ```ts\nconst x = 1;\n```'],
  ])('falls back when there are no letters: %s', (_case, text) => {
    expect(detectDirection(text)).toBe('ltr');
    expect(detectDirection(text, 'rtl')).toBe('rtl');
  });
});
