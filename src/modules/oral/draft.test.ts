import test from 'node:test';
import assert from 'node:assert/strict';
import { findOralTopic, ORAL_FORMAT, ORAL_TOPICS, RUBRIC } from './topics';
import { decodeOralDraft, emptyOralDraft, hasOralDraft, loadOralDraft, MAX_NOTES, parseMark, saveOralDraft, selfPoints } from './draft';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

test('published season maxima distinguish talk time from total talk plus answers', () => {
  assert.deepEqual([ORAL_FORMAT.season, ORAL_FORMAT.preparationMinutes, ORAL_FORMAT.speechMinutes,
    ORAL_FORMAT.speechAndAnswersMinutes], ['2024/25', 60, 5, 10]);
  assert.equal(ORAL_FORMAT.maxPoints, 50);
  assert.equal(RUBRIC.reduce((sum, item) => sum + item.max, 0), 50);
  assert.equal(RUBRIC.slice(0, 8).reduce((sum, item) => sum + item.max, 0), 35);
  assert.equal(RUBRIC.slice(8).reduce((sum, item) => sum + item.max, 0), 15);
  assert.equal(new Set(RUBRIC.map((item) => item.id)).size, RUBRIC.length);
});

test('two authored tasks supply a short source, independent discussion and a peer question', () => {
  assert.equal(ORAL_TOPICS.length, 2);
  assert.equal(new Set(ORAL_TOPICS.map((topic) => topic.id)).size, 2);
  assert.equal(findOralTopic('missing'), undefined);
  for (const topic of ORAL_TOPICS) {
    assert.equal(findOralTopic(topic.id), topic);
    assert.ok(topic.source.excerpt.split(/\s+/).length <= 25);
    assert.ok(topic.source.url.startsWith('https:'));
    assert.equal(topic.outline.length, 4);
    assert.equal(topic.discussion.length, 2);
    assert.notEqual(topic.discussion[0].question, topic.discussion[1].question);
    assert.ok(topic.peer.claim.length > 10 && topic.peer.possibleQuestion.length > 10);
  }
});

test('self marks are optional, accept manual zero and never exceed published bounds', () => {
  assert.equal(parseMark('', 5), undefined);
  assert.equal(parseMark('-1', 5), undefined);
  assert.equal(parseMark('1.5', 5), undefined);
  assert.equal(parseMark('0', 5), 0);
  assert.equal(parseMark('10', 5), 5);
  assert.deepEqual(selfPoints({}), { entered: 0, total: 0 });
  assert.deepEqual(selfPoints({ epoch: 0, problem: 2, jury: 7 }), { entered: 2, total: 2 });
  const maximum = Object.fromEntries(RUBRIC.map((criterion) => [criterion.id, criterion.max]));
  assert.deepEqual(selfPoints(maximum), { entered: 11, total: 50 });
});

test('draft holds step, notes and marks locally per topic revision, with isolated reset', () => {
  const store = memoryStorage();
  const [a, b] = ORAL_TOPICS;
  assert.ok(a && b);
  const x = emptyOralDraft();
  const y = emptyOralDraft();
  assert.equal(hasOralDraft(x), false);
  x.step = 4;
  assert.equal(hasOralDraft(x), true);
  x.fields.ownQuestion = 'Что доказывает фрагмент?';
  x.marks.jury = 0;
  y.fields.notes = 'Прочёл другой источник';
  y.step = 2;
  assert.ok(saveOralDraft(a, x, store) && saveOralDraft(b, y, store));
  assert.deepEqual(loadOralDraft(a, store), x);
  assert.deepEqual(loadOralDraft({ ...a, revision: a.revision + 1 }, store), emptyOralDraft());
  assert.equal(saveOralDraft(a, emptyOralDraft(), store), true);
  assert.deepEqual(loadOralDraft(a, store), emptyOralDraft());
  assert.deepEqual(loadOralDraft(b, store), y);
});

test('decode discards malformed fields and quota failures do not erase input', () => {
  assert.deepEqual(decodeOralDraft('broken'), emptyOralDraft());
  const proof = decodeOralDraft(JSON.stringify({
    fields: { notes: 'А'.repeat(MAX_NOTES + 40), jury: 123 }, step: 7, marks: { epoch: 90, problem: 1.5, evidence: 0 },
  }));
  assert.equal(proof.fields.notes.length, MAX_NOTES);
  assert.equal(proof.fields.jury, '');
  assert.equal(proof.step, 0);
  assert.deepEqual(proof.marks, { evidence: 0 });
  const unavailable = {
    getItem(): never { throw new Error('denied'); },
    setItem(): never { throw new Error('quota'); },
    removeItem(): never { throw new Error('denied'); },
  };
  assert.equal(saveOralDraft({ id: 'test', revision: 1 }, proof, unavailable), false);
  assert.equal(proof.fields.notes.length, MAX_NOTES);
});
