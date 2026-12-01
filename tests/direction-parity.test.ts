// @vitest-environment node
import { detectTextDirection } from 'streamdown';
import { describe, expect, it } from 'vitest';
import { detectDirection } from '@/registry/hiwar/core/direction';

/**
 * The composer uses our detectDirection; rendered markdown uses Streamdown's dir="auto".
 * If they disagree, a message flips direction between typing and sending.
 * Lives outside registry/hiwar/core because core must not depend on a React package.
 * Plain prose only: Streamdown strips code via its markdown parser, not this function.
 */
const prose = [
  'دالة التنظيف تعمل قبل إعادة التشغيل',
  'The cleanup runs before the effect re-runs',
  'React هي مكتبة لبناء واجهات المستخدم',
  'Use useState مع React for local state',
  'The Arabic word for dialogue is حوار',
  'اختبر المكوّن في Strict Mode',
  'Configure components.json with rtl enabled',
  'التثبيت عبر pnpm',
  'When userId changes, and on unmount',
  'بدون مصفوفة',
  'שלום עולם',
  'الحد ١٠ ميغابايت',
  'abc ابت',
  'ابت abc',
];

describe('direction parity with Streamdown', () => {
  it.each(prose)('agrees on: %s', (text) => {
    expect(detectDirection(text)).toBe(detectTextDirection(text));
  });
});
