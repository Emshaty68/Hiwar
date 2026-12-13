import { afterEach, describe, expect, it, vi } from 'vitest';
import { THEME_KEY, THEME_SCRIPT } from './theme';

/** Runs the head script the way a browser would, with a given saved choice and OS setting. */
function run({ saved, os }: { saved?: string; os: 'dark' | 'light' }) {
  document.documentElement.className = '';
  localStorage.clear();
  if (saved) localStorage.setItem(THEME_KEY, saved);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('dark') && os === 'dark' }));
  new Function(THEME_SCRIPT)();
  return document.documentElement.classList.contains('dark');
}

describe('theme script (the head script that sets the theme before paint)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('follows the OS when nothing is saved', () => {
    expect(run({ os: 'dark' })).toBe(true);
    expect(run({ os: 'light' })).toBe(false);
  });

  it('prefers the saved choice to the OS', () => {
    expect(run({ saved: 'light', os: 'dark' })).toBe(false);
    expect(run({ saved: 'dark', os: 'light' })).toBe(true);
  });

  it('does not throw when storage is blocked, and leaves the page light', () => {
    document.documentElement.className = '';
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => new Function(THEME_SCRIPT)()).not.toThrow();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    vi.restoreAllMocks();
  });
});
