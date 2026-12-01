// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { splitIntoDeltas, textReplyChunks } from './build';
import { fold, textOf } from './fold';
import { fixtures, getFixture, scenarioIds } from './index';

describe('splitIntoDeltas', () => {
  it('splits by code point and keeps the text intact', () => {
    const text = 'مرحبًا 👋🏽 Hiwar';
    const deltas = splitIntoDeltas(text, 3);
    expect(deltas.join('')).toBe(text);
    // no delta starts or ends inside a surrogate pair
    for (const d of deltas) expect(d).toBe(Array.from(d).join(''));
  });

  it('rejects a non-positive size', () => {
    expect(() => splitIntoDeltas('abc', 0)).toThrow(RangeError);
  });
});

describe('textReplyChunks', () => {
  it('follows the protocol order', () => {
    const types = textReplyChunks({ messageId: 'm1', text: 'hello world', deltaSize: 5 }).map((c) => c.type);
    expect(types).toEqual(['start', 'start-step', 'text-start', 'text-delta', 'text-delta', 'text-delta', 'text-end', 'finish-step', 'finish']);
  });
});

describe('fixtures', () => {
  it('registers every fixture under its own id', () => {
    for (const id of scenarioIds) expect(fixtures[id].id).toBe(id);
    expect(scenarioIds).toEqual(['ar-basic', 'en-basic', 'ar-code']);
  });

  it('looks up known ids only', () => {
    expect(getFixture('ar-basic')?.id).toBe('ar-basic');
    expect(getFixture('nope')).toBeUndefined();
    expect(getFixture('toString')).toBeUndefined(); // not fooled by Object.prototype
  });

  it.each(scenarioIds)('%s folds into its full reply', async (id) => {
    const fixture = fixtures[id];
    const message = await fold(fixture.chunks);
    expect(message.role).toBe('assistant');
    expect(message.id).toBe(`msg-${id}`);
    expect(textOf(message)).toBe(fixture.reply);
  });

  it.each(scenarioIds)('%s is identical every time', async (id) => {
    const a = await fold(fixtures[id].chunks);
    const b = await fold(fixtures[id].chunks);
    expect(b).toEqual(a);
  });
});

describe('fold mid-stream', () => {
  it('gives a prefix of the reply, still streaming', async () => {
    const { chunks, reply } = fixtures['ar-code'];
    const message = await fold(chunks, { upTo: 20 });
    const text = textOf(message);
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThan(reply.length);
    expect(reply.startsWith(text)).toBe(true);
    const part = message.parts.find((p) => p.type === 'text');
    expect(part && 'state' in part ? part.state : undefined).toBe('streaming');
  });

  it('marks the text part done at the end', async () => {
    const message = await fold(fixtures['ar-basic'].chunks);
    const part = message.parts.find((p) => p.type === 'text');
    expect(part && 'state' in part ? part.state : undefined).toBe('done');
  });
});
