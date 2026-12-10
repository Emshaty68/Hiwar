import type { Decorator, Preview } from '@storybook/nextjs-vite';
import { fontVariables } from '../app/fonts';
import { HiwarProvider } from '../registry/hiwar/ui/hiwar-provider';
import '../app/globals.css';

type Dir = 'rtl' | 'ltr';

/**
 * Applies the toolbar's locale, direction and theme to the whole preview document,
 * not just a wrapper, so portals (popovers, dialogs) and the `.dark` variant see them too,
 * and gives every story a HiwarProvider with the same locale and direction.
 */
const withHiwarContext: Decorator = (Story, context) => {
  const locale = context.globals.locale as 'ar' | 'en';
  const dir = context.globals.dir as Dir;
  const theme = context.globals.theme as 'light' | 'dark';

  const root = document.documentElement;
  root.lang = locale;
  root.dir = dir;
  root.classList.toggle('dark', theme === 'dark');
  root.classList.add(...fontVariables.split(' '));

  return (
    <HiwarProvider locale={locale} dir={dir}>
      <div lang={locale} dir={dir} className="min-h-screen bg-background p-6 text-foreground">
        <Story />
      </div>
    </HiwarProvider>
  );
};

const preview: Preview = {
  decorators: [withHiwarContext],
  globalTypes: {
    locale: {
      description: 'UI language',
      toolbar: {
        title: 'Locale',
        icon: 'globe',
        items: [
          { value: 'ar', title: 'العربية (ar)' },
          { value: 'en', title: 'English (en)' },
        ],
        dynamicTitle: true,
      },
    },
    dir: {
      description: 'Page direction',
      toolbar: {
        title: 'Direction',
        icon: 'transfer',
        items: [
          { value: 'rtl', title: 'RTL' },
          { value: 'ltr', title: 'LTR' },
        ],
        dynamicTitle: true,
      },
    },
    theme: {
      description: 'Colour theme',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
  },
  // Arabic-first: stories open in Arabic, right-to-left.
  initialGlobals: { locale: 'ar', dir: 'rtl', theme: 'light' },
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
  },
};

export default preview;
