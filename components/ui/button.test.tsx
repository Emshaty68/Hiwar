import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './button';

// Smoke test: proves jsdom, Testing Library and jest-dom matchers are wired up.
describe('Button (shadcn)', () => {
  it('renders an accessible button with an Arabic label', () => {
    render(<Button>إرسال</Button>);
    expect(screen.getByRole('button', { name: 'إرسال' })).toBeInTheDocument();
  });
});
