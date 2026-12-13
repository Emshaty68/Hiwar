import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { HiwarMessage, HiwarPart, Locale } from '../core/types';
import { HiwarProvider } from './hiwar-provider';
import { UserMessage } from './user-message';

const message = (...texts: string[]): HiwarMessage => ({
  id: 'u1',
  role: 'user',
  status: 'complete',
  parts: texts.map((text): HiwarPart => ({ type: 'text', text })),
});

function setup({ locale = 'en', text = 'Which city has the best weather?', onEdit = vi.fn() as ((id: string, text: string) => void) | undefined } = {}) {
  const user = userEvent.setup();
  const ui = (edit: typeof onEdit) => (
    <HiwarProvider locale={locale as Locale}>
      <UserMessage message={message(text)} onEdit={edit} />
    </HiwarProvider>
  );
  const view = render(ui(onEdit));
  return { user, onEdit, update: (edit: typeof onEdit) => view.rerender(ui(edit)), container: view.container };
}

const editButton = () => screen.getByRole('button', { name: /^(Edit|تعديل)$/ });
const box = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const send = () => screen.getByRole('button', { name: /^(Send|إرسال)$/ });
const cancel = () => screen.getByRole('button', { name: /^(Cancel|إلغاء)$/ });

describe('UserMessage · the Edit button', () => {
  it('is there only when onEdit is given and the message has text', () => {
    render(
      <HiwarProvider locale="en">
        <UserMessage message={message('Which city?')} />
      </HiwarProvider>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is not there for a message with no text', () => {
    render(
      <HiwarProvider locale="en">
        <UserMessage
          message={{ id: 'u1', role: 'user', status: 'complete', parts: [{ type: 'file', id: 'f1', name: 'a.png', mediaType: 'image/png' }] }}
          onEdit={vi.fn()}
        />
      </HiwarProvider>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['en', 'Edit'],
    ['ar', 'تعديل'],
  ] as const)('%s: is named %s, and sits under the bubble', (locale, name) => {
    const { container } = setup({ locale });
    const button = screen.getByRole('button', { name });
    const bubble = container.querySelector('p')!.parentElement!;
    expect(bubble.nextElementSibling).toBe(button);
  });
});

describe('UserMessage · the box', () => {
  it('opens in place of the bubble and the button, with the text, focused, the caret at its end', async () => {
    const { user, container } = setup();
    await user.click(editButton());
    expect(box().value).toBe('Which city has the best weather?');
    expect(box()).toHaveFocus();
    expect(box().selectionStart).toBe(box().value.length);
    expect(box().selectionEnd).toBe(box().value.length);
    expect(container.querySelector('p')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it.each([
    ['en', 'Edit your message'],
    ['ar', 'تعديل رسالتك'],
  ] as const)('%s: is a group and a text box, both named "%s"', async (locale, name) => {
    const { user } = setup({ locale });
    await user.click(screen.getByRole('button', { name: locale === 'en' ? 'Edit' : 'تعديل' }));
    expect(screen.getByRole('group', { name })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name })).toBe(box());
  });

  it('puts a message of several paragraphs in the box as one text, a blank line between them', async () => {
    const user = userEvent.setup();
    render(
      <HiwarProvider locale="en">
        <UserMessage message={message('First.', 'Second.')} onEdit={vi.fn()} />
      </HiwarProvider>,
    );
    await user.click(editButton());
    expect(box().value).toBe('First.\n\nSecond.');
  });

  it.each([
    ['Arabic typed in an English UI', 'en', 'اشرح لي الدالة', 'rtl'],
    ['English typed in an Arabic UI', 'ar', 'Explain the cleanup', 'ltr'],
  ] as const)('takes the direction of what is typed: %s', async (_, locale, text, dir) => {
    const { user } = setup({ locale, text: 'x' });
    await user.click(screen.getByRole('button', { name: locale === 'en' ? 'Edit' : 'تعديل' }));
    await user.clear(box());
    await user.type(box(), text);
    expect(box().getAttribute('dir')).toBe(dir);
  });
});

describe('UserMessage · Send', () => {
  it('waits for text that is not empty and not what the message already says', async () => {
    const { user, onEdit } = setup();
    await user.click(editButton());
    expect(send()).toBeDisabled();

    await user.type(box(), '  ');
    expect(send()).toBeDisabled();

    await user.clear(box());
    expect(send()).toBeDisabled();
    await user.type(box(), '   Which city has the best weather?  ');
    expect(send()).toBeDisabled();

    await user.clear(box());
    await user.type(box(), 'Which city is warmest?');
    expect(send()).toBeEnabled();
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('hands the message id and the trimmed text to onEdit, and closes the box', async () => {
    const { user, onEdit, container } = setup();
    await user.click(editButton());
    await user.clear(box());
    await user.type(box(), '  Which city is warmest?  ');
    await user.click(send());
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('u1', 'Which city is warmest?');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(container.querySelector('p')).not.toBeNull();
  });

  it('is sent by Enter, and Shift+Enter adds a line instead', async () => {
    const { user, onEdit } = setup();
    await user.click(editButton());
    await user.clear(box());
    await user.type(box(), 'first{Shift>}{Enter}{/Shift}second');
    expect(box().value).toBe('first\nsecond');
    expect(onEdit).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('u1', 'first\nsecond');
  });

  it('does nothing on Enter while there is nothing new to send', async () => {
    const { user, onEdit } = setup();
    await user.click(editButton());
    await user.keyboard('{Enter}');
    expect(onEdit).not.toHaveBeenCalled();
    expect(box()).toBeInTheDocument();
  });
});

describe('UserMessage · Cancel', () => {
  it.each([
    ['the Cancel button', async (user: ReturnType<typeof userEvent.setup>) => user.click(cancel())],
    ['Escape', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
  ])('%s closes the box with nothing sent, and focus goes back to Edit', async (_, close) => {
    const { user, onEdit } = setup();
    await user.click(editButton());
    await user.type(box(), ' and more');
    await close(user);
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(editButton()).toHaveFocus();
  });

  it('forgets what was typed: the next time the box opens with the message again', async () => {
    const { user } = setup();
    await user.click(editButton());
    await user.type(box(), ' and more');
    await user.keyboard('{Escape}');
    await user.click(editButton());
    expect(box().value).toBe('Which city has the best weather?');
  });
});

describe('UserMessage · an input method never sends or cancels', () => {
  it.each([
    ['Chrome and Firefox flag the keydown', { isComposing: true }, false],
    ['the composition started and has not ended', {}, true],
    ['Safari ended the composition first, but keyCode is 229', { keyCode: 229 }, false],
  ])('%s', async (_, keydown, started) => {
    const { user, onEdit } = setup();
    await user.click(editButton());
    await user.type(box(), ' now');
    if (started) fireEvent.compositionStart(box());

    fireEvent.keyDown(box(), { key: 'Enter', ...keydown });
    fireEvent.keyDown(box(), { key: 'Escape', ...keydown });
    expect(onEdit).not.toHaveBeenCalled();
    expect(box()).toBeInTheDocument();

    fireEvent.compositionEnd(box());
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('u1', 'Which city has the best weather? now');
  });
});

describe('UserMessage · when a reply starts', () => {
  it('closes the box when onEdit goes away, and the button is back, with the box closed, when it returns', async () => {
    const { user, update, onEdit } = setup();
    await user.click(editButton());
    update(undefined);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();

    update(onEdit);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(editButton()).toBeInTheDocument();
  });
});

describe('UserMessage · files (T4.2)', () => {
  const withFiles = (...parts: HiwarPart[]): HiwarMessage => ({ id: 'u1', role: 'user', status: 'complete', parts });
  const image: HiwarPart = { type: 'file', id: 'f1', name: 'photo.png', mediaType: 'image/png', url: 'data:image/png;base64,AAAA' };
  const doc: HiwarPart = { type: 'file', id: 'f2', name: 'brief.pdf', mediaType: 'application/pdf', url: 'data:application/pdf;base64,AAAA' };
  const text: HiwarPart = { type: 'text', text: 'what is this?' };
  const renderIt = (message: HiwarMessage, onEdit?: () => void) =>
    render(
      <HiwarProvider locale="en">
        <UserMessage message={message} onEdit={onEdit} />
      </HiwarProvider>,
    );

  it('shows an image as a picture named after the file, above the bubble', () => {
    const { container } = renderIt(withFiles(image, text));
    const img = screen.getByRole('img', { name: 'photo.png' });
    expect(img.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    const bubble = screen.getByText('what is this?');
    expect(img.compareDocumentPosition(bubble) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('[data-hiwar="message-files"]')).not.toBeNull();
  });

  it('shows any other file as a chip with its name', () => {
    renderIt(withFiles(doc, text));
    expect(screen.getByText('brief.pdf')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('shows an image with no usable address as a chip, never as a picture', () => {
    renderIt(withFiles({ ...image, url: 'javascript:alert(1)' }, { ...image, id: 'f3', name: 'b.png', url: undefined }));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('photo.png')).toBeTruthy();
    expect(screen.getByText('b.png')).toBeTruthy();
  });

  it('draws no bubble for a message of only files', () => {
    const { container } = renderIt(withFiles(image));
    expect(container.querySelector('.bg-accent')).toBeNull();
  });

  it('has no Edit button, since an edit would drop the files', () => {
    renderIt(withFiles(image, text), vi.fn());
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });
});
