import { describe, expect, it } from 'vitest';
import { hasPendingApproval, pendingApprovals } from './approval';
import type { HiwarMessage, HiwarPart, HiwarToolPart } from './types';

const tool = (name: string, over: Partial<HiwarToolPart> = {}): HiwarToolPart => ({
  type: 'tool',
  id: `t-${name}`,
  name,
  state: 'awaiting-approval',
  approval: { id: `a-${name}` },
  ...over,
});
const reply = (...parts: HiwarPart[]): HiwarMessage => ({ id: 'r', role: 'assistant', status: 'complete', parts });
const question: HiwarMessage = { id: 'q', role: 'user', status: 'complete', parts: [{ type: 'text', text: 'hi' }] };

describe('pendingApprovals', () => {
  it('lists the latest reply\'s tool calls that wait, in order', () => {
    const a = tool('sendEmail');
    const b = tool('deleteFile');
    expect(pendingApprovals([question, reply({ type: 'text', text: 'ok' }, a, b)])).toEqual([a, b]);
  });

  it('skips tool calls in any other state', () => {
    const states = ['input-streaming', 'running', 'done', 'error', 'denied'] as const;
    for (const state of states) expect(pendingApprovals([reply(tool('x', { state }))])).toEqual([]);
  });

  it('skips one that has an answer already, even if its state is behind', () => {
    expect(pendingApprovals([reply(tool('x', { approval: { id: 'a', decision: 'approved' } }))])).toEqual([]);
    expect(pendingApprovals([reply(tool('x', { approval: { id: 'a', decision: 'rejected' } }))])).toEqual([]);
  });

  it('looks at the latest message only', () => {
    expect(pendingApprovals([reply(tool('old')), question])).toEqual([]);
    expect(pendingApprovals([reply(tool('old')), reply({ type: 'text', text: 'new' })])).toEqual([]);
  });

  it('is empty for no messages', () => {
    expect(pendingApprovals([])).toEqual([]);
    expect(hasPendingApproval([])).toBe(false);
  });
});

describe('hasPendingApproval', () => {
  it('is true while a request waits and false once it is answered', () => {
    expect(hasPendingApproval([reply(tool('x'))])).toBe(true);
    expect(hasPendingApproval([reply(tool('x', { state: 'running', approval: { id: 'a', decision: 'approved' } }))])).toBe(false);
  });
});
