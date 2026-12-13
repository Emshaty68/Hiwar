import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createStrings } from '../core/strings';
import { Markdown } from './markdown';

const ar = createStrings('ar');
const en = createStrings('en');

/** T5.1: a link the sanitizer blocks keeps its text and gets a label in the UI's language. */
describe('Markdown · a blocked link', () => {
  it('shows the link text and "link blocked" in English, with no English-only suffix or tooltip', () => {
    const { container } = render(<Markdown strings={en}>{'See [the bad one](javascript:alert(1)) now.'}</Markdown>);
    const blocked = container.querySelector('[data-hiwar="link-blocked"]')!;
    expect(blocked.textContent).toBe('the bad one (link blocked)');
    expect(container.textContent).not.toContain('[blocked]');
    expect(container.querySelector('[title]')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
  });

  it('says it in Arabic', () => {
    const { container } = render(<Markdown strings={ar}>{'روابط: [رابط خطير](javascript:alert(1)).'}</Markdown>);
    expect(container.querySelector('[data-hiwar="link-blocked"]')!.textContent).toBe(`رابط خطير (${ar.linkBlocked})`);
    expect(container.textContent).not.toContain('[blocked]');
    expect(container.textContent).not.toContain('Blocked URL');
  });

  it('leaves a safe link a link', () => {
    const { container } = render(<Markdown strings={en}>{'[ok](https://example.com/a) and [bad](javascript:x)'}</Markdown>);
    expect(container.querySelectorAll('[data-hiwar="link-blocked"]')).toHaveLength(1);
    expect(container.textContent).toContain('ok');
  });
});
