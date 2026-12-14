'use client';

import { useLayoutEffect } from 'react';
import { applyTheme } from './theme';

/**
 * Switching language remounts <html> (the locale layout is the root layout), and React gives it back
 * only its own classes: `dark` is lost and the head script does not run again. This puts the theme
 * back before the browser paints.
 */
export function ThemeKeeper() {
  useLayoutEffect(applyTheme, []);
  return null;
}
