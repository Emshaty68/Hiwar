import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { formatTime } from '../core/format';
import type { Approval, HiwarToolPart, Locale, NumberingSystem } from '../core/types';
import { ApprovalCard } from './approval-card';
import { HiwarProvider } from './hiwar-provider';

const input = { to: ['sara', 'noura', 'lina'], message: 'Hi {name}, نحتاج إلى عارضات' };
const inputText = JSON.stringify(input, null, 2);
const askedWhy = 'Scout wants to send this message to 3 candidates.';
const decidedAt = '2026-12-12T14:14:00.000Z';

/** The call as the adapter gives it while the request waits. */
const asking = (approval: Partial<Approval> = {}, extra: Partial<HiwarToolPart> = {}): HiwarToolPart => ({
  type: 'tool',
  id: 'call-1',
  name: 'send_outreach',
  state: 'awaiting-approval',
  input,
  approval: { id: 'ap-1', requestReason: askedWhy, ...approval },
  ...extra,
});
/** After a yes the call runs; after a no it is denied. */
const approved = (approval: Partial<Approval> = {}) => asking({ decision: 'approved', decidedAt, ...approval }, { state: 'running' });
const rejected = (approval: Partial<Approval> = {}) => asking({ decision: 'rejected', ...approval }, { state: 'denied' });

const renderIn = (locale: Locale, ui: ReactElement, numberingSystem?: NumberingSystem) =>
  render(
    <HiwarProvider locale={locale} numberingSystem={numberingSystem}>
      {ui}
    </HiwarProvider>,
  );
const card = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-hiwar="approval"]')!;
const result = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-hiwar="approval-result"]')!;
const buttonNames = () => screen.queryAllByRole('button').map((button) => button.textContent);

const copy = {
  ar: { title: 'مطلوب موافقتك', approve: 'موافقة', reject: 'رفض', approved: 'تمت الموافقة', rejected: 'مرفوض', line: 'لن يُرسل شيء قبل موافقتك.', field: 'سبب الرفض (اختياري)', cancel: 'إلغاء', reason: 'السبب:' },
  en: { title: 'Approval needed', approve: 'Approve', reject: 'Reject', approved: 'Approved', rejected: 'Rejected', line: 'Nothing is sent until you approve.', field: 'Reason for rejecting (optional)', cancel: 'Cancel', reason: 'Reason:' },
} as const;

describe('ApprovalCard · a request that waits', () => {
  it.each(['ar', 'en'] as const)('%s: what is asked, the call and its input, the two buttons, and the line under them', (locale) => {
    const text = copy[locale];
    const { container } = renderIn(locale, <ApprovalCard part={asking()} onApprove={vi.fn()} onReject={vi.fn()} />);

    expect(card(container)).toHaveAttribute('data-state', 'pending');
    expect(screen.getByRole('group', { name: text.title })).toBe(card(container));
    expect(screen.getByText(askedWhy)).toBeInTheDocument();
    expect(screen.getByText('send_outreach')).toBeInTheDocument();
    expect(container.querySelector('pre')).toHaveTextContent(inputText.replace(/\s+/g, ' '));
    expect(buttonNames()).toEqual([text.approve, text.reject]);
    expect(screen.getByText(text.line)).toBeInTheDocument();
    // Nothing is decided yet.
    expect(result(container)).toBeNull();
  });

  it('the name and the input are LTR code in any UI; the words of the request take their own direction', () => {
    const { container } = renderIn('ar', <ApprovalCard part={asking()} onApprove={vi.fn()} onReject={vi.fn()} />);
    expect(screen.getByText('send_outreach')).toHaveAttribute('dir', 'ltr');
    const code = container.querySelector('pre')!;
    expect(code).toHaveAttribute('dir', 'ltr');
    expect(code.textContent).toBe(inputText);
    expect(screen.getByText(askedWhy)).toHaveAttribute('dir', 'auto');
  });

  it('shows a tool that takes nothing as its name alone, and a request with no words of its own without them', () => {
    const { container } = renderIn('en', <ApprovalCard part={asking({ requestReason: undefined }, { input: undefined })} />);
    expect(container.querySelector('pre')).toBeNull();
    expect(screen.getByText('send_outreach')).toBeInTheDocument();
    expect(container.querySelector('[dir="auto"]')).toBeNull();
  });

  it('a request with a blank reason shows no line for it', () => {
    const { container } = renderIn('en', <ApprovalCard part={asking({ requestReason: '   ' })} />);
    expect(container.querySelector('[dir="auto"]')).toBeNull();
  });

  it.each([
    ['neither handler', undefined, undefined],
    ['only onApprove', vi.fn(), undefined],
    ['only onReject', undefined, vi.fn()],
  ] as const)('with %s: what is asked, with nothing to press and no line about pressing it', (_case, onApprove, onReject) => {
    const { container } = renderIn('en', <ApprovalCard part={asking()} onApprove={onApprove} onReject={onReject} />);
    expect(card(container)).toHaveAttribute('data-state', 'pending');
    expect(screen.getByText(askedWhy)).toBeInTheDocument();
    expect(buttonNames()).toEqual([]);
    expect(screen.queryByText(copy.en.line)).toBeNull();
  });
});

describe('ApprovalCard · Approve', () => {
  it('asks for the approval, once, and never for Reject', async () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    renderIn('en', <ApprovalCard part={asking()} onApprove={onApprove} onReject={onReject} />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onApprove).toHaveBeenCalledExactlyOnceWith('ap-1');
    expect(onReject).not.toHaveBeenCalled();
  });

  it('a second press, before the card has locked, does nothing', async () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    renderIn('en', <ApprovalCard part={asking()} onApprove={onApprove} onReject={onReject} />);
    const approve = screen.getByRole('button', { name: 'Approve' });
    await userEvent.dblClick(approve);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.type(screen.getByRole('textbox'), '{Enter}');
    expect(onApprove).toHaveBeenCalledOnce();
    // Nor does Reject, once the request is answered.
    expect(onReject).not.toHaveBeenCalled();
  });

  it('is reached and pressed from the keyboard: Approve, then Reject, in that order', async () => {
    const onApprove = vi.fn();
    renderIn('en', <ApprovalCard part={asking()} onApprove={onApprove} onReject={vi.fn()} />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Reject' })).toHaveFocus();
    await userEvent.tab({ shift: true });
    await userEvent.keyboard('{Enter}');
    expect(onApprove).toHaveBeenCalledExactlyOnceWith('ap-1');
  });
});

describe('ApprovalCard · Reject', () => {
  const open = async (onReject = vi.fn()) => {
    const view = renderIn('en', <ApprovalCard part={asking()} onApprove={vi.fn()} onReject={onReject} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    return { ...view, onReject, field: screen.getByRole('textbox', { name: copy.en.field }) };
  };

  it.each(['ar', 'en'] as const)('%s: opens a one-line field for the reason, which is optional, in place of the two buttons', async (locale) => {
    const text = copy[locale];
    const onReject = vi.fn();
    renderIn(locale, <ApprovalCard part={asking()} onApprove={vi.fn()} onReject={onReject} />);
    await userEvent.click(screen.getByRole('button', { name: text.reject }));

    const field = screen.getByRole('textbox', { name: text.field });
    expect(field).toHaveFocus();
    expect(field).toHaveValue('');
    // Reject to confirm, and a way back: Approve is gone while the reason is asked.
    expect(buttonNames()).toEqual([text.reject, text.cancel]);
    expect(screen.getByText(text.line)).toBeInTheDocument();
    expect(onReject).not.toHaveBeenCalled();
  });

  it('Enter sends the reason, trimmed, with the approval', async () => {
    const { onReject, field } = await open();
    await userEvent.type(field, '  wrong city for this campaign  {Enter}');
    expect(onReject).toHaveBeenCalledExactlyOnceWith('ap-1', 'wrong city for this campaign');
  });

  it('the Reject button confirms it as well', async () => {
    const { onReject, field } = await open();
    await userEvent.type(field, 'too soon');
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onReject).toHaveBeenCalledExactlyOnceWith('ap-1', 'too soon');
  });

  it.each(['', '   '])('rejects with no reason at all for %j: the reason is optional', async (typed) => {
    const { onReject, field } = await open();
    if (typed) await userEvent.type(field, typed);
    await userEvent.keyboard('{Enter}');
    expect(onReject).toHaveBeenCalledExactlyOnceWith('ap-1', undefined);
  });

  it('presses count once: Enter, then the button, then Enter again, send one rejection', async () => {
    const { onReject, field } = await open();
    await userEvent.type(field, 'no{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.keyboard('{Enter}');
    expect(onReject).toHaveBeenCalledOnce();
  });

  it.each([
    ['Escape', async () => userEvent.keyboard('{Escape}')],
    ['Cancel', async () => userEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
  ] as const)('%s goes back to the two buttons, with focus on Reject, nothing sent and the typed words dropped', async (_how, back) => {
    const { onReject, field } = await open();
    await userEvent.type(field, 'half a reas');
    await back();

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(buttonNames()).toEqual(['Approve', 'Reject']);
    expect(screen.getByRole('button', { name: 'Reject' })).toHaveFocus();
    expect(onReject).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.getByRole('textbox', { name: copy.en.field })).toHaveValue('');
  });

  describe('an input method (IME) that uses Enter and Escape for its own words', () => {
    it.each([
      ['isComposing', { isComposing: true }],
      ['keyCode 229, as Safari reports it after the composition ended', { keyCode: 229 }],
    ])('Enter does not confirm while %s', async (_case, init) => {
      const { onReject, field } = await open();
      fireEvent.keyDown(field, { key: 'Enter', ...init });
      expect(onReject).not.toHaveBeenCalled();
      expect(field).toBeInTheDocument();
    });

    it('Enter and Escape wait for the composition to end', async () => {
      const { onReject, field } = await open();
      fireEvent.compositionStart(field);
      fireEvent.keyDown(field, { key: 'Enter' });
      fireEvent.keyDown(field, { key: 'Escape' });
      expect(onReject).not.toHaveBeenCalled();
      expect(field).toBeInTheDocument();

      fireEvent.compositionEnd(field);
      fireEvent.keyDown(field, { key: 'Enter' });
      expect(onReject).toHaveBeenCalledExactlyOnceWith('ap-1', undefined);
    });
  });

  it('the field takes the direction of what is typed, the UI’s while empty', async () => {
    const { field } = await open();
    expect(field).toHaveAttribute('dir', 'ltr');
    await userEvent.type(field, 'مدينة');
    expect(field).toHaveAttribute('dir', 'rtl');
    await userEvent.clear(field);
    expect(field).toHaveAttribute('dir', 'ltr');
  });
});

describe('ApprovalCard · decided', () => {
  const timeOf = (locale: Locale, numberingSystem?: NumberingSystem) => formatTime(locale, decidedAt, { numberingSystem });

  it.each(['ar', 'en'] as const)('%s, approved: locked, with the time, and the title and the request kept', (locale) => {
    const text = copy[locale];
    const { container } = renderIn(locale, <ApprovalCard part={approved()} onApprove={vi.fn()} onReject={vi.fn()} />);

    expect(card(container)).toHaveAttribute('data-state', 'approved');
    // Still "Approval needed": the card is the record of what was asked.
    expect(screen.getByRole('group', { name: text.title })).toBeInTheDocument();
    expect(screen.getByText(askedWhy)).toBeInTheDocument();
    expect(container.querySelector('pre')?.textContent).toBe(inputText);

    expect(result(container)).toHaveTextContent(`${text.approved} · ${timeOf(locale)}`);
    expect(result(container).querySelector('bdi')).toHaveTextContent(timeOf(locale));
    // Locked: no buttons, even though the handlers are given, and no line about pressing them.
    expect(buttonNames()).toEqual([]);
    expect(screen.queryByText(text.line)).toBeNull();
  });

  it('shows the time in Arabic-Indic digits when the UI is set to them, never the raw timestamp', () => {
    const { container } = renderIn('ar', <ApprovalCard part={approved()} />, 'arab');
    expect(result(container)).toHaveTextContent(`تمت الموافقة · ${timeOf('ar', 'arab')}`);
    expect(result(container).textContent).toMatch(/[٠-٩]/);
    expect(result(container).textContent).not.toContain('2026');
  });

  it('shows just "Approved" when the time is not known, as for a decision made before a reload', () => {
    const { container } = renderIn('en', <ApprovalCard part={approved({ decidedAt: undefined })} />);
    expect(result(container)).toHaveTextContent(/^Approved$/);
    expect(result(container).querySelector('bdi')).toBeNull();
  });

  it('shows just "Approved" when the time is not a time', () => {
    const { container } = renderIn('en', <ApprovalCard part={approved({ decidedAt: 'yesterday' })} />);
    expect(result(container)).toHaveTextContent(/^Approved$/);
  });

  it.each(['ar', 'en'] as const)('%s, rejected: locked, "Rejected" with no time, and the reason as it was given', (locale) => {
    const text = copy[locale];
    const reason = locale === 'ar' ? 'مدينة خاطئة لهذه الحملة.' : 'Wrong city for this campaign.';
    // The time is known, as it is for every decision, and still not shown: the Figma gives it to Approved alone.
    const { container } = renderIn(locale, <ApprovalCard part={rejected({ decidedAt, reason })} onApprove={vi.fn()} onReject={vi.fn()} />);

    expect(card(container)).toHaveAttribute('data-state', 'rejected');
    expect(screen.getByRole('group', { name: text.title })).toBeInTheDocument();
    expect(result(container).textContent).toBe(text.rejected);
    const line = screen.getByText(text.reason, { exact: false });
    expect(line).toHaveTextContent(`${text.reason} ${reason}`);
    // The reason is its own words, isolated from the label's direction.
    expect(within(line).getByText(reason).tagName).toBe('BDI');
    expect(buttonNames()).toEqual([]);
  });

  it.each([undefined, '', '   '])('shows no reason line for a rejection with the reason %j', (reason) => {
    const { container } = renderIn('en', <ApprovalCard part={rejected({ reason })} />);
    expect(result(container)).toHaveTextContent(/^Rejected$/);
    expect(screen.queryByText('Reason:', { exact: false })).toBeNull();
  });

  it('a reason that came with an approval is not shown: only a rejection has one to give', () => {
    renderIn('en', <ApprovalCard part={approved({ reason: 'looks fine' })} />);
    expect(screen.queryByText(/looks fine/)).toBeNull();
  });
});

describe('ApprovalCard · focus after a decision', () => {
  it('moves to the result when the card was answered with Approve, since the button that had it is gone', async () => {
    const onApprove = vi.fn();
    const props = { onApprove, onReject: vi.fn() };
    const { container, rerender } = renderIn('en', <ApprovalCard part={asking()} {...props} />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveFocus();

    // The adapter answers: the same card, now decided.
    rerender(
      <HiwarProvider locale="en">
        <ApprovalCard part={approved()} {...props} />
      </HiwarProvider>,
    );
    expect(result(container)).toHaveFocus();
    // Reachable by script and by a click, never a stop in the tab order.
    expect(result(container)).toHaveAttribute('tabindex', '-1');
  });

  it('moves there as well when the card was answered with Reject and a reason', async () => {
    const props = { onApprove: vi.fn(), onReject: vi.fn() };
    const { container, rerender } = renderIn('en', <ApprovalCard part={asking()} {...props} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.type(screen.getByRole('textbox'), 'wrong city{Enter}');

    rerender(
      <HiwarProvider locale="en">
        <ApprovalCard part={rejected({ reason: 'wrong city' })} {...props} />
      </HiwarProvider>,
    );
    expect(result(container)).toHaveFocus();
  });

  it('stays where it is for a decision made elsewhere, or a card that arrives already decided', () => {
    const props = { onApprove: vi.fn(), onReject: vi.fn() };
    const { container, rerender } = renderIn('en', <ApprovalCard part={asking()} {...props} />);
    rerender(
      <HiwarProvider locale="en">
        <ApprovalCard part={approved()} {...props} />
      </HiwarProvider>,
    );
    expect(result(container)).not.toHaveFocus();
    expect(document.body).toHaveFocus();

    const arrived = renderIn('ar', <ApprovalCard part={rejected()} />);
    expect(result(arrived.container)).not.toHaveFocus();
  });
});

describe('ApprovalCard · when it draws nothing', () => {
  it.each([
    ['a call with no approval', { approval: undefined }],
    ['a call running with an approval nobody decided', { state: 'running' as const }],
    ['a call that finished with an approval nobody decided', { state: 'done' as const }],
  ])('%s', (_case, extra) => {
    const { container } = renderIn('en', <ApprovalCard part={asking({}, extra)} onApprove={vi.fn()} onReject={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('draws a decided approval whatever state the call is in: the call went on, or failed, after the yes', () => {
    for (const state of ['running', 'done', 'error'] as const) {
      const { container, unmount } = renderIn('en', <ApprovalCard part={{ ...approved(), state }} />);
      expect(card(container)).toHaveAttribute('data-state', 'approved');
      unmount();
    }
  });
});
