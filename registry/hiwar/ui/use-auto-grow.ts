'use client';

import { type RefObject, useLayoutEffect } from 'react';

/**
 * Grows a textarea with its text, up to its max height (then it scrolls). CSS `field-sizing: content`
 * does this where it is supported; elsewhere the box is measured after each change. Shared by the
 * Composer (T1.6) and the box where a message is edited (T4.1).
 */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string) {
  useLayoutEffect(() => {
    const textarea = ref.current;
    if (!textarea || supportsFieldSizing()) return;
    textarea.style.height = 'auto';
    if (textarea.scrollHeight > 0) textarea.style.height = `${textarea.scrollHeight}px`;
  }, [ref, value]);
}

function supportsFieldSizing(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('field-sizing', 'content');
}
