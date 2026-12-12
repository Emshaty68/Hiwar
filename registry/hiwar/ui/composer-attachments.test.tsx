import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStrings } from '../core/strings';
import type { Locale } from '../core/types';
import { Composer, type ComposerProps } from './composer';
import { HiwarProvider } from './hiwar-provider';

const png = (name = 'photo.png', size = 10) => new File([new Uint8Array(size)], name, { type: 'image/png' });
const pdf = (name = 'brief.pdf', size = 10) => new File([new Uint8Array(size)], name, { type: 'application/pdf' });
const zip = (name = 'archive.zip') => new File([new Uint8Array(10)], name, { type: 'application/zip' });

let urlCount = 0;
let created: string[] = [];
let revoked: string[] = [];

beforeEach(() => {
  urlCount = 0;
  created = [];
  revoked = [];
  vi.stubGlobal('URL', Object.assign(URL, {
    createObjectURL: () => {
      const url = `blob:test/${urlCount++}`;
      created.push(url);
      return url;
    },
    revokeObjectURL: (url: string) => void revoked.push(url),
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup({ locale = 'en', ...props }: { locale?: Locale } & Partial<ComposerProps> = {}) {
  const onSend = vi.fn<(text: string, files?: File[]) => void>();
  const strings = createStrings(locale);
  const ui = (
    <HiwarProvider locale={locale}>
      <Composer status="idle" onSend={onSend} onStop={() => {}} attachments {...props} />
    </HiwarProvider>
  );
  const view = render(ui);
  const input = () => document.querySelector<HTMLInputElement>('[data-hiwar="file-input"]') as HTMLInputElement;
  return {
    user: userEvent.setup(),
    onSend,
    strings,
    view,
    input,
    box: () => screen.getByRole<HTMLTextAreaElement>('textbox'),
    form: () => document.querySelector('[data-hiwar="composer"]') as HTMLFormElement,
    sendButton: () => screen.getByRole('button', { name: strings.send }),
    pick: (...files: File[]) => fireEvent.change(input(), { target: { files } }),
    chips: () => screen.queryAllByRole('listitem'),
  };
}

describe('Composer · attachments', () => {
  it('is off unless asked for: no paperclip, no input', () => {
    setup({ attachments: false });
    expect(screen.queryByRole('button', { name: 'Attach a file' })).toBeNull();
    expect(document.querySelector('[data-hiwar="file-input"]')).toBeNull();
  });

  it('opens the file chooser from the paperclip, and names the types it takes', async () => {
    const { user, input } = setup();
    const click = vi.spyOn(input(), 'click');
    await user.click(screen.getByRole('button', { name: 'Attach a file' }));
    expect(click).toHaveBeenCalledOnce();
    expect(input().multiple).toBe(true);
    expect(input().accept).toBe('image/*,application/pdf,text/*,.md');
  });

  it('shows a chip with the name and a localised size for each file picked', () => {
    const { pick, chips } = setup();
    pick(png('photo.png', 1500), pdf('brief.pdf', 2_000_000));
    const items = chips();
    expect(items).toHaveLength(2);
    expect(within(items[0] as HTMLElement).getByText('photo.png')).toBeTruthy();
    expect(within(items[0] as HTMLElement).getByText('1.5 kB')).toBeTruthy();
    expect(within(items[1] as HTMLElement).getByText('2 MB')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Attachments' })).toBeTruthy();
  });

  it('writes the size in Arabic units', () => {
    const { pick } = setup({ locale: 'ar' });
    pick(pdf('brief.pdf', 2_000_000));
    expect(screen.getByText('2 ميغابايت')).toBeTruthy();
  });

  it('previews an image with an object URL, and a PDF with an icon only', () => {
    const { pick, chips } = setup();
    pick(png(), pdf());
    expect(created).toEqual(['blob:test/0']);
    expect(chips()[0]?.querySelector('img')?.getAttribute('src')).toBe('blob:test/0');
    expect(chips()[1]?.querySelector('img')).toBeNull();
  });

  it('turns away a file of the wrong type, and keeps its chip with the reason', () => {
    const { pick, chips } = setup();
    pick(zip());
    expect(within(chips()[0] as HTMLElement).getByRole('alert').textContent).toBe('File type not supported');
    expect(created).toEqual([]);
  });

  it('turns away a file over the size limit, with the limit in the reason', () => {
    const { pick } = setup({ attachments: { maxBytes: 100 } });
    pick(png('big.png', 101));
    expect(screen.getByRole('alert').textContent).toBe('File too large · max 100 bytes');
  });

  it('turns away the file past the count limit', () => {
    const { pick, chips } = setup({ attachments: { maxFiles: 2 } });
    pick(png('1.png'), png('2.png'));
    pick(png('3.png'));
    expect(chips()).toHaveLength(3);
    expect(screen.getByRole('alert').textContent).toBe('Too many files · max 2');
  });

  it('takes the accept rules the app gives', () => {
    const { pick } = setup({ attachments: { accept: ['application/pdf'] } });
    pick(png());
    expect(screen.getByRole('alert').textContent).toBe('File type not supported');
  });

  it('removes a chip, revokes its preview and puts focus back in the box', async () => {
    const { user, pick, chips, box } = setup();
    pick(png('photo.png'));
    await user.click(screen.getByRole('button', { name: 'Remove attachment: photo.png' }));
    expect(chips()).toHaveLength(0);
    expect(revoked).toEqual(['blob:test/0']);
    expect(document.activeElement).toBe(box());
  });

  it('revokes every preview when the Composer goes away', () => {
    const { pick, view } = setup();
    pick(png('1.png'), png('2.png'));
    view.unmount();
    expect(revoked.sort()).toEqual(['blob:test/0', 'blob:test/1']);
  });

  it('revokes a preview once: not again at unmount after its chip was removed', async () => {
    const { user, pick, view } = setup();
    pick(png('1.png'), png('2.png'));
    await user.click(screen.getByRole('button', { name: 'Remove attachment: 1.png' }));
    view.unmount();
    expect(revoked.sort()).toEqual(['blob:test/0', 'blob:test/1']);
  });

  it('lets the same file be picked again after it was removed', async () => {
    const { user, pick, input } = setup();
    pick(png());
    expect(input().value).toBe('');
    await user.click(screen.getByRole('button', { name: /Remove attachment/ }));
    pick(png());
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('Composer · attachments · paste and drop', () => {
  it('attaches a pasted file and swallows the paste when there is no text with it', () => {
    const { box, chips } = setup();
    const notPrevented = fireEvent.paste(box(), { clipboardData: { files: [png('shot.png')], types: ['Files'], getData: () => '' } });
    expect(chips()).toHaveLength(1);
    expect(notPrevented).toBe(false);
  });

  it('attaches the files but still pastes the text when both are on the clipboard', () => {
    const { box, chips } = setup();
    const notPrevented = fireEvent.paste(box(), { clipboardData: { files: [png('cells.png')], types: ['text/plain', 'Files'], getData: () => 'a\tb' } });
    expect(chips()).toHaveLength(1);
    expect(notPrevented).toBe(true);
  });

  it('pastes plain text untouched', () => {
    const { box, chips } = setup();
    const notPrevented = fireEvent.paste(box(), { clipboardData: { files: [], types: ['text/plain'], getData: () => 'hello' } });
    expect(chips()).toHaveLength(0);
    expect(notPrevented).toBe(true);
  });

  it('attaches files dropped on the box, and shows the drop state while one is dragged over', () => {
    const { form, chips } = setup();
    const dataTransfer = { types: ['Files'], files: [pdf('brief.pdf')] };
    fireEvent.dragEnter(form(), { dataTransfer });
    expect(form().getAttribute('data-dragging')).toBe('true');
    fireEvent.drop(form(), { dataTransfer });
    expect(form().hasAttribute('data-dragging')).toBe(false);
    expect(chips()).toHaveLength(1);
  });

  it('stays in the drop state while the drag moves over the box\'s children, and leaves it at the edge', () => {
    const { form, box } = setup();
    const dataTransfer = { types: ['Files'], files: [] };
    fireEvent.dragEnter(form(), { dataTransfer });
    fireEvent.dragEnter(box(), { dataTransfer });
    fireEvent.dragLeave(form(), { dataTransfer });
    expect(form().getAttribute('data-dragging')).toBe('true');
    fireEvent.dragLeave(box(), { dataTransfer });
    expect(form().hasAttribute('data-dragging')).toBe(false);
  });

  it('ignores a drag that carries text, not files', () => {
    const { form } = setup();
    fireEvent.dragEnter(form(), { dataTransfer: { types: ['text/plain'], files: [] } });
    expect(form().hasAttribute('data-dragging')).toBe(false);
  });

  it('allows the drop (cancels dragover) only for files', () => {
    const { form } = setup();
    expect(fireEvent.dragOver(form(), { dataTransfer: { types: ['Files'], files: [] } })).toBe(false);
    expect(fireEvent.dragOver(form(), { dataTransfer: { types: ['text/plain'], files: [] } })).toBe(true);
  });

  it('does nothing with a drop when attachments are off', () => {
    const { form } = setup({ attachments: false });
    const dataTransfer = { types: ['Files'], files: [png()] };
    fireEvent.dragEnter(form(), { dataTransfer });
    expect(form().hasAttribute('data-dragging')).toBe(false);
    expect(fireEvent.drop(form(), { dataTransfer })).toBe(true);
  });
});

describe('Composer · attachments · sending', () => {
  it('sends the text with the files that passed, and clears the chips and previews', async () => {
    const { user, box, pick, onSend, chips } = setup();
    const photo = png();
    pick(photo, zip());
    await user.type(box(), 'what is this?');
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('what is this?', [photo]);
    expect(chips()).toHaveLength(0);
    expect(revoked).toEqual(['blob:test/0']);
  });

  it('sends only files, with empty text', async () => {
    const { user, pick, onSend } = setup();
    const doc = pdf();
    pick(doc);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledExactlyOnceWith('', [doc]);
  });

  it('keeps Send disabled when the only file was turned away', () => {
    const { pick, sendButton } = setup();
    pick(zip());
    expect((sendButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it('does not send a turned-away file along with the text', async () => {
    const { user, box, pick, onSend } = setup();
    pick(zip());
    await user.type(box(), 'hi{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('hi');
  });

  it('calls onSend with the text alone when there are no files', async () => {
    const { user, box, onSend } = setup();
    await user.type(box(), 'hi{Enter}');
    expect(onSend.mock.calls[0]).toEqual(['hi']);
  });

  it('keeps the files, and does not send, while a reply streams', async () => {
    const onSend = vi.fn();
    render(
      <HiwarProvider locale="en">
        <Composer status="streaming" onSend={onSend} onStop={() => {}} attachments />
      </HiwarProvider>,
    );
    fireEvent.change(document.querySelector('[data-hiwar="file-input"]') as HTMLInputElement, { target: { files: [png()] } });
    await userEvent.setup().type(screen.getByRole('textbox'), '{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });
});
