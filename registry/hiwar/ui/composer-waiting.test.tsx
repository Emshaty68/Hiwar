import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createStrings } from '../core/strings';
import type { Locale } from '../core/types';
import { Composer } from './composer';
import { HiwarProvider } from './hiwar-provider';

/** T5.1: while an approval request waits, the Composer takes text but holds Send and says why. */
function setup(locale: Locale, awaitingApproval: boolean, enterToSend: boolean | 'auto' = 'auto') {
  const onSend = vi.fn();
  const strings = createStrings(locale);
  const ui = (waiting: boolean) => (
    <HiwarProvider locale={locale}>
      <Composer status="idle" onSend={onSend} onStop={() => {}} awaitingApproval={waiting} enterToSend={enterToSend} attachments />
    </HiwarProvider>
  );
  const view = render(ui(awaitingApproval));
  return {
    onSend,
    strings,
    user: userEvent.setup(),
    box: screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings.composerPlaceholder }),
    send: () => screen.getByRole<HTMLButtonElement>('button', { name: strings.send }),
    setWaiting: (waiting: boolean) => view.rerender(ui(waiting)),
  };
}

describe.each(['ar', 'en'] as const)('Composer · an approval request waits (%s)', (locale) => {
  it('lets you type, but Send is disabled and Enter and Ctrl+Enter send nothing', async () => {
    const { user, onSend, box, send } = setup(locale, true);
    await user.type(box, 'next question');
    expect(box.value).toBe('next question');
    expect(send()).toBeDisabled();
    await user.type(box, '{Enter}');
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSend).not.toHaveBeenCalled();
    expect(box.value).toBe('next question');
  });

  it('shows why, in words, and the box is described by it; the usual keyboard help is not shown', () => {
    const { box, strings } = setup(locale, true);
    const why = screen.getByText(strings.answerApprovalFirst);
    expect(why).toBeVisible();
    expect(box).toHaveAccessibleDescription(strings.answerApprovalFirst);
    expect(screen.queryByText(strings.enterToSend)).toBeNull();
  });

  it('is described by the hold on a touch screen too, where there is no keyboard help to replace', () => {
    const { box, strings } = setup(locale, true, false);
    expect(box).toHaveAccessibleDescription(strings.answerApprovalFirst);
  });

  it('holds a message of only files as well', async () => {
    const { user, onSend, send } = setup(locale, true);
    const input = document.querySelector<HTMLInputElement>('[data-hiwar="file-input"]')!;
    await user.upload(input, new File(['x'], 'a.txt', { type: 'text/plain' }));
    expect(send()).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it('goes back to normal once the request is answered, with what was typed meanwhile', async () => {
    const { user, onSend, box, send, setWaiting, strings } = setup(locale, true);
    await user.type(box, 'ready');
    setWaiting(false);
    expect(screen.queryByText(strings.answerApprovalFirst)).toBeNull();
    expect(send()).toBeEnabled();
    await user.type(box, '{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('ready');
  });

  it('changes nothing when no request waits', async () => {
    const { user, onSend, box, strings } = setup(locale, false);
    expect(screen.queryByText(strings.answerApprovalFirst)).toBeNull();
    await user.type(box, 'hi{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('hi');
  });
});
