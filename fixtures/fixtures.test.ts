// @vitest-environment node
import { isToolUIPart, type UIMessage, type UIMessageChunk } from 'ai';
import { describe, expect, it } from 'vitest';
import { toHiwar } from '../registry/hiwar/adapters/ai-sdk/to-hiwar';
import { detectDirection } from '../registry/hiwar/core/direction';
import type { HiwarMessage, HiwarPart } from '../registry/hiwar/core/types';
import { splitIntoDeltas, textReplyChunks, toolInputChunks } from './build';
import { fold, textOf } from './fold';
import { fixtures, getFixture, type ScenarioId, scenarioIds } from './index';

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

describe('toolInputChunks', () => {
  it('streams the input as JSON in pieces, then gives it whole', () => {
    const input = { query: 'دالة التنظيف', limit: 2 };
    const chunks = toolInputChunks({ toolCallId: 'c1', toolName: 'search', input, deltaSize: 5 });
    expect(chunks[0]).toEqual({ type: 'tool-input-start', toolCallId: 'c1', toolName: 'search' });
    expect(chunks.at(-1)).toEqual({ type: 'tool-input-available', toolCallId: 'c1', toolName: 'search', input });
    const deltas = chunks.slice(1, -1).map((c) => (c.type === 'tool-input-delta' ? c.inputTextDelta : ''));
    expect(deltas.length).toBeGreaterThan(1);
    expect(deltas.join('')).toBe(JSON.stringify(input));
  });
});

describe('fixtures', () => {
  it('registers every fixture under its own id, in the order of ARCHITECTURE.md §7', () => {
    for (const id of scenarioIds) expect(fixtures[id].id).toBe(id);
    expect(scenarioIds).toEqual([
      'ar-basic',
      'en-basic',
      'ar-code',
      'ar-latin-start',
      'ar-table',
      'ar-nested-list',
      'ar-tool',
      'en-tool-error',
      'ar-approval',
      'en-approval',
      'ar-citations',
      'ar-error',
      'ar-unclosed-fence',
    ]);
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

  it.each(scenarioIds)('%s follows the stream protocol', (id) => {
    const { chunks } = fixtures[id];
    expect(chunks[0]).toEqual({ type: 'start', messageId: `msg-${id}` });
    // Only the failing fixture ends without "finish": its last chunk is the error.
    expect(chunks.at(-1)?.type).toBe(id === 'ar-error' ? 'error' : 'finish');
    expect(protocolErrors(chunks, { open: id === 'ar-error' })).toEqual([]);
  });
});

/**
 * What breaks the protocol's nesting: steps open and close in turn, a text or tool input only
 * inside a step, every text that starts ends and every tool input that starts becomes available
 * (unless the stream is cut off: `open`). The AI SDK would rebuild a tool's input from its
 * deltas alone, so a missing tool-input-available shows nowhere else. A `continuation` is the
 * stream after the answer to an approval request: it starts with the outcome of the call that was
 * answered, before its first step, since the server runs (or denies) the tool before the model speaks.
 */
function protocolErrors(
  chunks: readonly UIMessageChunk[],
  { open, continuation = false }: { open: boolean; continuation?: boolean },
): string[] {
  const errors: string[] = [];
  let inStep = false;
  let steps = 0;
  const texts = new Set<string>();
  const inputs = new Set<string>();
  chunks.forEach((chunk, i) => {
    const where = `${chunk.type} at ${i}`;
    if (chunk.type === 'start-step') {
      if (inStep) errors.push(`${where}: step already open`);
      inStep = true;
      steps++;
    } else if (continuation && steps === 0 && (chunk.type === 'tool-output-available' || chunk.type === 'tool-output-denied')) {
      // The outcome of the call that was answered.
    } else if (chunk.type === 'finish-step') {
      if (!inStep) errors.push(`${where}: no step open`);
      if (texts.size) errors.push(`${where}: text still open`);
      if (inputs.size) errors.push(`${where}: tool input still streaming`);
      inStep = false;
    } else if (chunk.type === 'finish') {
      if (inStep) errors.push(`${where}: step still open`);
    } else if (chunk.type === 'start' || chunk.type === 'error') {
      // start comes first; error can come at any point
    } else if (!inStep) {
      errors.push(`${where}: outside a step`);
    }
    if (chunk.type === 'text-start') texts.add(chunk.id);
    if (chunk.type === 'text-delta' && !texts.has(chunk.id)) errors.push(`${where}: text not started`);
    if (chunk.type === 'text-end' && !texts.delete(chunk.id)) errors.push(`${where}: text not started`);
    if (chunk.type === 'tool-input-start') inputs.add(chunk.toolCallId);
    if (chunk.type === 'tool-input-delta' && !inputs.has(chunk.toolCallId)) errors.push(`${where}: tool input not started`);
    if (chunk.type === 'tool-input-available') inputs.delete(chunk.toolCallId);
  });
  if (!open && texts.size) errors.push(`text never ended: ${[...texts].join(', ')}`);
  if (!open && inputs.size) errors.push(`tool input never completed: ${[...inputs].join(', ')}`);
  return errors;
}

/** The reply as Hiwar's UI gets it: folded by the AI SDK, then mapped by the adapter. */
async function hiwarReply(id: ScenarioId): Promise<HiwarMessage> {
  const reply: UIMessage = await fold(fixtures[id].chunks);
  const failure = fixtures[id].chunks.find((c) => c.type === 'error');
  const [message] = toHiwar([reply], failure ? { status: 'error', error: new Error(failure.errorText) } : { status: 'ready' });
  return message!;
}

const partTypes = (parts: readonly HiwarPart[]) => parts.map((p) => (p.type === 'tool' ? `tool:${p.state}` : p.type));

describe('what each new fixture gives the UI', () => {
  it('ar-latin-start: every line starts with an English word and is still RTL', () => {
    const lines = fixtures['ar-latin-start'].reply.split('\n').filter(Boolean);
    expect(lines.length).toBeGreaterThanOrEqual(5);
    for (const line of lines) {
      const firstLetter = line.match(/\p{L}/u)?.[0] ?? '';
      expect(firstLetter, line).toMatch(/[A-Za-z]/);
      expect(detectDirection(line), line).toBe('rtl');
    }
  });

  it('ar-table: a header, its separator and three rows', () => {
    const rows = fixtures['ar-table'].reply.split('\n').filter((line) => line.startsWith('|'));
    expect(rows).toHaveLength(5);
    expect(rows.some((row) => /^\| [A-Za-z ]+ \|/.test(row))).toBe(true); // a cell that is all English
  });

  it('ar-nested-list: lists nested three levels deep', () => {
    const indents = new Set(fixtures['ar-nested-list'].reply.split('\n').map((line) => line.match(/^ */)![0].length));
    expect([...indents].sort()).toEqual([0, 3, 5]);
  });

  it('ar-tool: text, a tool call that is done, then more text', async () => {
    const message = await hiwarReply('ar-tool');
    expect(message.status).toBe('complete');
    expect(partTypes(message.parts)).toEqual(['text', 'tool:done', 'text']);
    expect(message.parts[1]).toMatchObject({
      name: 'searchLessons',
      input: { query: 'دالة التنظيف في useEffect', limit: 2 },
      output: { results: [{ title: 'الدرس 4: التأثيرات الجانبية' }, { title: 'الدرس 7: جلب البيانات' }] },
    });
  });

  it('en-tool-error: the tool fails, the reply does not', async () => {
    const message = await hiwarReply('en-tool-error');
    expect(message.status).toBe('complete');
    expect(partTypes(message.parts)).toEqual(['text', 'tool:error', 'text']);
    expect(message.parts[1]).toMatchObject({ name: 'getDeploymentStatus', errorText: 'Status service timed out after 10 s' });
  });

  it('ar-approval: ends with the tool call waiting for a decision', async () => {
    const message = await hiwarReply('ar-approval');
    expect(partTypes(message.parts)).toEqual(['text', 'tool:awaiting-approval']);
    expect(message.parts[1]).toMatchObject({
      name: 'deleteDrafts',
      approval: { id: 'approval-delete-1', requestReason: 'الحذف نهائي ولا يمكن التراجع عنه.' },
    });
  });

  it('en-approval: a search that is done, a few words, then a message that waits for a decision', async () => {
    const message = await hiwarReply('en-approval');
    expect(message.status).toBe('complete');
    expect(partTypes(message.parts)).toEqual(['tool:done', 'text', 'tool:awaiting-approval']);
    expect(message.parts[0]).toMatchObject({
      name: 'search_talent',
      input: { city: 'Riyadh', category: 'model', month: 'March' },
      output: 'Found 3 matches: Sara A. (سارة), Noura K., Lina M.',
    });
    expect(message.parts[2]).toMatchObject({
      name: 'send_outreach',
      input: { to: ['sara', 'noura', 'lina'] },
      approval: { id: 'approval-send-1', requestReason: 'Scout wants to send this message to 3 candidates.' },
    });
  });

  it('ar-citations: two numbered sources, and a reply that cites both', async () => {
    const message = await hiwarReply('ar-citations');
    expect(partTypes(message.parts)).toEqual(['source', 'source', 'text']);
    expect(message.parts.slice(0, 2)).toMatchObject([
      { index: 1, id: 'src-1', title: 'useEffect – React' },
      { index: 2, id: 'src-2', title: 'الدرس 4: التأثيرات الجانبية' },
    ]);
    expect(fixtures['ar-citations'].reply).toMatch(/\[1\].*\[2\]/);
  });

  it('ar-error: fails mid-sentence and keeps the text that arrived', async () => {
    const message = await hiwarReply('ar-error');
    expect(message.status).toBe('error');
    expect(message.error?.message).toBe('The model stopped responding (upstream timeout).');
    expect(partTypes(message.parts)).toEqual(['text']);
    expect(fixtures['ar-error'].reply).not.toMatch(/[.؟!]$/);
  });

  it('ar-error: its retry is the whole reply, from the same start, and follows the protocol', async () => {
    const { reply, retry } = fixtures['ar-error'];
    expect(retry!.reply.startsWith(`${reply} `)).toBe(true);
    expect(retry!.reply).toMatch(/\.$/);
    expect(retry!.chunks.at(-1)?.type).toBe('finish');
    expect(protocolErrors(retry!.chunks, { open: false })).toEqual([]);
    expect(textOf(await fold(retry!.chunks))).toBe(retry!.reply);
    // Only ar-error has a retry of its own.
    expect(scenarioIds.filter((id) => fixtures[id].retry !== undefined)).toEqual(['ar-error']);
  });

  it('ar-unclosed-fence: ends inside a code block, because of the length limit', () => {
    const { reply, chunks } = fixtures['ar-unclosed-fence'];
    expect(reply.match(/^```/gm)).toHaveLength(1);
    expect(chunks.at(-1)).toEqual({ type: 'finish', finishReason: 'length' });
  });
});

describe('approval continuations (T3.2)', () => {
  const withContinuation = scenarioIds.filter((id) => fixtures[id].continuation !== undefined);
  const cases = withContinuation.flatMap((id) => [
    [id, 'approved'],
    [id, 'rejected'],
  ] as const);

  /** The reply as useChat has it once the person answered: the request's part carries the decision. */
  function answered(message: UIMessage, approved: boolean): UIMessage {
    const parts = message.parts.map((part) =>
      isToolUIPart(part) && part.state === 'approval-requested'
        ? { ...part, state: 'approval-responded', approval: { ...part.approval, approved } }
        : part,
    );
    return { ...message, parts } as UIMessage;
  }

  it('belongs to the two fixtures whose reply ends with a request for approval, and to no other', () => {
    expect(withContinuation).toEqual(['ar-approval', 'en-approval']);
  });

  it.each(cases)('%s, %s: follows the stream protocol, in the reply’s own message', (id, answer) => {
    const { chunks } = fixtures[id].continuation![answer];
    expect(chunks[0]).toEqual({ type: 'start', messageId: `msg-${id}` });
    expect(chunks.at(-1)?.type).toBe('finish');
    expect(protocolErrors(chunks, { open: false, continuation: true })).toEqual([]);
  });

  it.each(cases)('%s, %s: finishes the call that was waiting, and the reply goes on in the same message', async (id, answer) => {
    const fixture = fixtures[id];
    const continuation = fixture.continuation![answer];
    const approved = answer === 'approved';

    const reply = await fold(fixture.chunks);
    const continued = await fold(continuation.chunks, { from: answered(reply, approved) });
    expect(continued.id).toBe(reply.id);
    expect(textOf(continued)).toBe([fixture.reply, continuation.reply].join('\n\n'));

    const [before] = toHiwar([reply], { status: 'ready' });
    const [after] = toHiwar([continued], { status: 'ready' });
    const waiting = before!.parts.find((part) => part.type === 'tool' && part.state === 'awaiting-approval');
    const call = after!.parts.find((part) => part.type === 'tool' && part.id === (waiting as { id: string }).id);
    expect(call).toMatchObject({ state: approved ? 'done' : 'denied', approval: { decision: approved ? 'approved' : 'rejected' } });
    // The result of an approved call; a denied one has none.
    expect(call && 'output' in call).toBe(approved);
    // Nothing is left waiting, and the closing words come last.
    expect(after!.parts.some((part) => part.type === 'tool' && part.state === 'awaiting-approval')).toBe(false);
    expect(after!.parts.at(-1)).toEqual({ type: 'text', text: continuation.reply });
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
