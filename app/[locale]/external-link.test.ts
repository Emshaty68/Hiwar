import { describe, expect, it } from 'vitest';
import { externalLinkProps } from './external-link';

describe('externalLinkProps', () => {
  it('leaves links within the site alone, relative or absolute', () => {
    for (const href of ['/ar', '/en/docs', '/storybook/index.html?path=/story/x', '/r/registry.json', '#top', 'https://hiwar-mu.vercel.app/en']) {
      expect(externalLinkProps(href), href).toEqual({});
    }
  });

  it('opens links that leave the site in a new tab', () => {
    for (const href of ['https://github.com/Mohamedkhaled68/Hiwar', '//example.com/x', 'https://hiwar-mu.vercel.app.example.com/']) {
      expect(externalLinkProps(href), href).toEqual({ target: '_blank', rel: 'noopener noreferrer' });
    }
  });
});
