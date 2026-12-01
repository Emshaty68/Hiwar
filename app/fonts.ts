import { IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans_Arabic } from 'next/font/google';

/**
 * Demo and Storybook fonts (D6). The kit itself ships no fonts: components read
 * `--font-sans` / `--font-mono`, which app/globals.css builds from these variables.
 * Plex Sans and Noto Sans Arabic are variable fonts (all weights in one file);
 * Plex Mono is not, so its weights are listed.
 */
const plexSans = IBM_Plex_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-plex-sans' });
const notoArabic = Noto_Sans_Arabic({ subsets: ['arabic'], display: 'swap', variable: '--font-noto-arabic' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], display: 'swap', variable: '--font-plex-mono' });

/** Put on <html> so every element (and portals) can use the font variables. */
export const fontVariables = [plexSans.variable, notoArabic.variable, plexMono.variable].join(' ');
