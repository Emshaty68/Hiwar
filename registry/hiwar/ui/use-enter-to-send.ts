'use client';

import { type KeyboardEvent, useSyncExternalStore } from 'react';

/**
 * Whether Enter sends (T4.3). A touch keyboard has no Shift+Enter, so there Enter would leave no way
 * to write a second line. With `'auto'` (the default), Enter sends where the main pointer is fine
 * (`(pointer: coarse)` is false) and adds a line on a touch screen, where only the Send button sends.
 * `true` and `false` force one or the other. On the server and before hydration it is `true`.
 */
export type EnterToSend = boolean | 'auto';

const COARSE = '(pointer: coarse)';

// `matchMedia?.` because jsdom and some embedded views don't have it: they get a fine pointer.
function subscribe(onChange: () => void) {
  const query = window.matchMedia?.(COARSE);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

const isCoarse = () => window.matchMedia?.(COARSE).matches ?? false;
const serverIsCoarse = () => false;

export function useEnterToSend(option: EnterToSend = 'auto'): boolean {
  const coarse = useSyncExternalStore(subscribe, isCoarse, serverIsCoarse);
  return option === 'auto' ? !coarse : option;
}

/**
 * Is this keydown a request to send? With Enter-to-send on: Enter without Shift. Off: only
 * Ctrl+Enter or Cmd+Enter (for a hardware keyboard on a tablet); a plain Enter adds a line.
 */
export function isSendKey(event: KeyboardEvent, enterToSend: boolean): boolean {
  if (event.key !== 'Enter') return false;
  return enterToSend ? !event.shiftKey : event.ctrlKey || event.metaKey;
}
