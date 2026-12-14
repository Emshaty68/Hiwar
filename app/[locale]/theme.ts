/** Where the demo remembers the theme the visitor picked: 'light' or 'dark'. */
export const THEME_KEY = 'hiwar-theme';

/** The same rule as the script below, for after React has started. */
export function applyTheme() {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    // Storage can be blocked; follow the OS.
  }
  const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.classList.toggle('dark', dark);
}

/**
 * Runs in <head> before the first paint, so a visitor on a dark OS never sees a light flash: the
 * saved choice wins, otherwise the OS setting. The switch keeps it up to date afterwards.
 */
export const THEME_SCRIPT = `(function(){try{var s=localStorage.getItem('${THEME_KEY}');var d=s?s==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}})()`;
