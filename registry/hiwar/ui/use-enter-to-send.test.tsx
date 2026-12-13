import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStrings } from '../core/strings';
import type { HiwarMessage } from '../core/types';
import { Composer } from './composer';
import { HiwarProvider } from './hiwar-provider';
import { isSendKey, useEnterToSend } from './use-enter-to-send';
import { UserMessage } from './user-message';

/** A `matchMedia` for `(pointer: coarse)` that can flip, as a tablet does when a keyboard is attached. */
function stubPointer(initial: 'coarse' | 'fine') {
  let coarse = initial === 'coarse';
  const listeners = new Set<() => void>();
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === '(pointer: coarse)' && coarse,
      media: query,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    })),
  );
  return {
    set(next: 'coarse' | 'fine') {
      coarse = next === 'coarse';
      act(() => listeners.forEach((listener) => listener()));
    },
    listeners,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const key = (init: Partial<ReactKeyboardEvent>) => ({ key: 'Enter', shiftKey: false, ctrlKey: false, metaKey: false, ...init }) as ReactKeyboardEvent;

describe('isSendKey', () => {
  it('with Enter-to-send on: Enter sends, Shift+Enter does not, other keys never', () => {
    expect(isSendKey(key({}), true)).toBe(true);
    expect(isSendKey(key({ shiftKey: true }), true)).toBe(false);
    expect(isSendKey(key({ key: 'a' }), true)).toBe(false);
  });

  it('with it off: plain Enter does not send; Ctrl+Enter and Cmd+Enter do', () => {
    expect(isSendKey(key({}), false)).toBe(false);
    expect(isSendKey(key({ shiftKey: true }), false)).toBe(false);
    expect(isSendKey(key({ ctrlKey: true }), false)).toBe(true);
    expect(isSendKey(key({ metaKey: true }), false)).toBe(true);
    expect(isSendKey(key({ key: 'a', ctrlKey: true }), false)).toBe(false);
  });
});

describe('useEnterToSend', () => {
  it("'auto' follows the pointer: yes for a fine one, no for a coarse one, and it changes live", () => {
    const pointer = stubPointer('fine');
    const { result } = renderHook(() => useEnterToSend());
    expect(result.current).toBe(true);
    pointer.set('coarse');
    expect(result.current).toBe(false);
    pointer.set('fine');
    expect(result.current).toBe(true);
  });

  it('true and false ignore the pointer', () => {
    stubPointer('coarse');
    expect(renderHook(() => useEnterToSend(true)).result.current).toBe(true);
    stubPointer('fine');
    expect(renderHook(() => useEnterToSend(false)).result.current).toBe(false);
  });

  it('is true where matchMedia does not exist', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(() => useEnterToSend()).result.current).toBe(true);
  });

  it('stops listening when it unmounts', () => {
    const pointer = stubPointer('fine');
    const { unmount } = renderHook(() => useEnterToSend());
    expect(pointer.listeners.size).toBe(1);
    unmount();
    expect(pointer.listeners.size).toBe(0);
  });
});

function composer(props: { enterToSend?: boolean | 'auto'; locale?: 'ar' | 'en' } = {}) {
  const onSend = vi.fn();
  const locale = props.locale ?? 'en';
  const strings = createStrings(locale);
  render(
    <HiwarProvider locale={locale}>
      <Composer status="idle" onSend={onSend} onStop={() => {}} enterToSend={props.enterToSend} />
    </HiwarProvider>,
  );
  return { onSend, strings, user: userEvent.setup(), box: screen.getByRole<HTMLTextAreaElement>('textbox') };
}

describe('Composer · Enter on a touch screen', () => {
  it('adds a line on Enter and sends only from the Send button', async () => {
    stubPointer('coarse');
    const { user, onSend, box, strings } = composer();
    await user.type(box, 'one{Enter}two');
    expect(box.value).toBe('one\ntwo');
    expect(onSend).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: strings.send }));
    expect(onSend).toHaveBeenCalledExactlyOnceWith('one\ntwo');
  });

  it('labels the keyboard key Enter, and drops the "Enter to send" help and its description', () => {
    stubPointer('coarse');
    const { box, strings } = composer();
    expect(box).toHaveAttribute('enterkeyhint', 'enter');
    expect(screen.queryByText(strings.enterToSend)).toBeNull();
    expect(box).not.toHaveAttribute('aria-describedby');
  });

  it('still sends on Ctrl+Enter and on Cmd+Enter', async () => {
    stubPointer('coarse');
    const { user, onSend, box } = composer();
    await user.type(box, 'hello{Control>}{Enter}{/Control}');
    expect(onSend).toHaveBeenLastCalledWith('hello');
    await user.type(box, 'again{Meta>}{Enter}{/Meta}');
    expect(onSend).toHaveBeenLastCalledWith('again');
  });

  it('keeps sending on Enter with a fine pointer, with its label and help', async () => {
    stubPointer('fine');
    const { user, onSend, box, strings } = composer();
    expect(box).toHaveAttribute('enterkeyhint', 'send');
    expect(screen.getByText(strings.enterToSend)).toBeInTheDocument();
    await user.type(box, 'hi{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('hi');
  });

  it('enterToSend={true} sends on Enter even on a touch screen', async () => {
    stubPointer('coarse');
    const forced = composer({ enterToSend: true });
    await forced.user.type(forced.box, 'a{Enter}');
    expect(forced.onSend).toHaveBeenCalledExactlyOnceWith('a');
  });

  it('enterToSend={false} adds a line even with a fine pointer', async () => {
    stubPointer('fine');
    const { user, onSend, box } = composer({ enterToSend: false });
    await user.type(box, 'a{Enter}b');
    expect(box.value).toBe('a\nb');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('switches when the pointer changes while it is open', async () => {
    const pointer = stubPointer('fine');
    const { user, onSend, box } = composer();
    pointer.set('coarse');
    await user.type(box, 'x{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveAttribute('enterkeyhint', 'enter');
  });

  it('works the same in Arabic', async () => {
    stubPointer('coarse');
    const { user, onSend, box } = composer({ locale: 'ar' });
    await user.type(box, 'سطر{Enter}آخر');
    expect(box.value).toBe('سطر\nآخر');
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe('UserMessage editor · Enter on a touch screen', () => {
  const message: HiwarMessage = { id: 'u1', role: 'user', status: 'complete', parts: [{ type: 'text', text: 'Which city?' }] };

  async function openEditor() {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    render(
      <HiwarProvider locale="en">
        <UserMessage message={message} onEdit={onEdit} />
      </HiwarProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    return { user, onEdit, box: screen.getByRole<HTMLTextAreaElement>('textbox') };
  }

  it('Enter adds a line and the Send button sends', async () => {
    stubPointer('coarse');
    const { user, onEdit, box } = await openEditor();
    await user.type(box, '{Enter}Which one?');
    expect(box.value).toBe('Which city?\nWhich one?');
    expect(onEdit).not.toHaveBeenCalled();
    expect(box).toHaveAttribute('enterkeyhint', 'enter');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('u1', 'Which city?\nWhich one?');
  });

  it('Enter still sends with a fine pointer', async () => {
    stubPointer('fine');
    const { user, onEdit, box } = await openEditor();
    await user.type(box, ' today{Enter}');
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('u1', 'Which city? today');
    expect(box).toHaveAttribute('enterkeyhint', 'send');
  });

  it('Escape still cancels', async () => {
    stubPointer('coarse');
    const { box } = await openEditor();
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
