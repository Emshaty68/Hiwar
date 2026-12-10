import { renderHook } from '@testing-library/react';
import { Direction } from 'radix-ui';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HiwarProvider, type HiwarProviderProps, useHiwar } from './hiwar-provider';

const wrapper = (props: Omit<HiwarProviderProps, 'children'>) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <HiwarProvider {...props}>{children}</HiwarProvider>;
  };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('HiwarProvider', () => {
  it.each([
    ['ar', 'rtl', 'إيقاف'],
    ['en', 'ltr', 'Stop'],
  ] as const)('%s: direction %s by default, for Hiwar and for Radix, and its own strings', (locale, dir, stop) => {
    const { result } = renderHook(() => ({ hiwar: useHiwar(), radix: Direction.useDirection() }), {
      wrapper: wrapper({ locale }),
    });
    expect(result.current.hiwar.locale).toBe(locale);
    expect(result.current.hiwar.dir).toBe(dir);
    expect(result.current.radix).toBe(dir);
    expect(result.current.hiwar.strings.stop).toBe(stop);
  });

  it('takes an explicit direction, string overrides and Arabic-Indic digits', () => {
    const { result } = renderHook(() => useHiwar(), {
      wrapper: wrapper({ locale: 'ar', dir: 'ltr', numberingSystem: 'arab', strings: { assistant: 'مساعد الدروس' } }),
    });
    expect(result.current.dir).toBe('ltr');
    expect(result.current.strings.assistant).toBe('مساعد الدروس');
    expect(result.current.strings.sources(3)).toBe('٣ مصادر');
  });

  it('gives the same value on every render while its props stay the same', () => {
    const { result, rerender } = renderHook(() => useHiwar(), {
      wrapper: wrapper({ locale: 'ar', strings: { send: 'أرسل' } }),
    });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it('tells you what is missing when there is no provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useHiwar())).toThrow(/HiwarProvider/);
  });
});
