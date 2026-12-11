import { createCodePlugin, type ThemeInput } from '@streamdown/code';

/**
 * Hiwar's code colours for Shiki. They are CSS variables, so light and dark follow the theme
 * tokens without a second theme. As in the Figma CodeBlock, code is text/code and comments are
 * text/secondary; nothing else is coloured (one accent, DESIGN.md).
 */
export const hiwarCodeTheme: ThemeInput = {
  name: 'hiwar',
  type: 'light',
  colors: {
    'editor.foreground': 'var(--code-foreground)',
    'editor.background': 'var(--code)',
  },
  tokenColors: [{ scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: 'var(--muted-foreground)' } }],
};

/**
 * Syntax highlighting for Markdown's code blocks: Shiki, through Streamdown's code plugin.
 * Markdown imports this module with import() the first time a reply has a code fence, so Shiki
 * stays out of the page's first bundle; each language's grammar then loads when first needed.
 */
export const codePlugin = createCodePlugin({ themes: [hiwarCodeTheme, hiwarCodeTheme] });
