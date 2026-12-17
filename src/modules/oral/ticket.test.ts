import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyOralDraft, loadOralDraft, saveOralDraft } from './draft';
import { proposeOralTicket } from './ticket';
import { ORAL_TOPICS } from './topics';

test('a proposal preserves each authored source with its own assignment and can offer the other topic', () => {
  const [a, b] = ORAL_TOPICS;
  assert.ok(a && b);
  const first = proposeOralTicket(ORAL_TOPICS, false, undefined, () => 0)!;
  const second = proposeOralTicket(ORAL_TOPICS, false, undefined, () => 0.99)!;
  assert.equal(first.topic, a);
  assert.equal(second.topic, b);
  assert.deepEqual(proposeOralTicket(ORAL_TOPICS, true, a.id, () => 0), {
    topic: b, timed: true, href: '/practice/oral/' + b.id + '?time=1',
  });
  assert.deepEqual(proposeOralTicket(ORAL_TOPICS, false, b.id, () => 0.99), first);
  assert.equal(proposeOralTicket([a], false, a.id, () => 0)?.topic, a);
  assert.equal(proposeOralTicket([], false, undefined, () => 0), undefined);
});

test('proposals for both modes preserve the active draft, absolute clock and missing draft keys', () => {
  const data = new Map<string, string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
  const [a, b] = ORAL_TOPICS;
  assert.ok(a && b);
  const firstDraft = emptyOralDraft();
  firstDraft.fields.notes = 'My untimed notes';
  const timedDraft = emptyOralDraft();
  timedDraft.timing = { preparationAt: 12345 };
  timedDraft.fields.notes = 'My strictly timed notes';
  saveOralDraft(a, firstDraft, store);
  saveOralDraft({ ...a, timed: true }, timedDraft, store);
  const before = [...data];
  const plain = proposeOralTicket(ORAL_TOPICS, false, undefined, () => 0)!;
  const timed = proposeOralTicket(ORAL_TOPICS, true, undefined, () => 0)!;
  assert.equal(plain.href, '/practice/oral/' + a.id);
  assert.equal(timed.href, plain.href + '?time=1');
  assert.deepEqual(loadOralDraft({ ...plain.topic, timed: plain.timed }, store), firstDraft);
  assert.deepEqual(loadOralDraft({ ...timed.topic, timed: timed.timed }, store), timedDraft);
  for (const isTimed of [false, true]) assert.equal(proposeOralTicket(ORAL_TOPICS, isTimed, a.id)?.topic, b);
  assert.deepEqual([...data], before);
});
