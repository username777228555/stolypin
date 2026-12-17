import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPARISON_CASES, findComparison } from './cases';
import {
  comparisonDraftKey, decodeComparison, emptyComparison, filledFields,
  loadComparison, MAX_ANSWER, persistComparison,
} from './draft';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

test('two authored cases cover similarity and difference, with separate facts and sources', () => {
  assert.deepEqual(COMPARISON_CASES.map((task) => task.kind), ['Сходство', 'Различие']);
  assert.equal(new Set(COMPARISON_CASES.map((task) => task.id)).size, 2);
  for (const task of COMPARISON_CASES) {
    assert.equal(findComparison(task.id), task);
    assert.ok(task.criterion.length > 10);
    assert.equal(task.model.pairs.length, 2);
    assert.notEqual(task.model.pairs[0], task.model.pairs[1]);
    assert.ok(task.references.length > 1 && task.references.every((source) => source.url.startsWith('https:')));
  }
  assert.equal(findComparison('missing'), undefined);
});

test('decode bounds answers and is safe with missing, corrupt and stale fields', () => {
  assert.deepEqual(decodeComparison(null), emptyComparison());
  assert.deepEqual(decodeComparison('{bad'), emptyComparison());
  assert.deepEqual(decodeComparison('{"answers":[],"step":"1"}'), emptyComparison());
  const loaded = decodeComparison(JSON.stringify({
    answers: { thesis: 'foo', a1: 17, b1: 'А'.repeat(MAX_ANSWER + 5), custom: 'untrusted' }, step: 7,
  }));
  assert.equal(loaded.step, 0);
  assert.equal(loaded.answers.thesis, 'foo');
  assert.equal(loaded.answers.a1, '');
  assert.equal(loaded.answers.b1.length, MAX_ANSWER);
  assert.equal(filledFields(loaded.answers), 2);
  assert.deepEqual(Object.keys(loaded.answers), ['thesis', 'a1', 'b1', 'a2', 'b2']);
});

test('draft and step follow their case, revision and fields (reset leaves other case alone)', () => {
  const storage = memoryStorage();
  const [a, b] = COMPARISON_CASES;
  assert.ok(a && b);
  const x = emptyComparison();
  x.answers.thesis = 'Пробный тезис';
  x.answers.a2 = 'Факт раннего судебника';
  x.step = 2;
  const y = emptyComparison();
  y.answers.b1 = 'Том Академии';
  y.step = 1;
  assert.equal(persistComparison(a, x, storage), true);
  assert.equal(persistComparison(b, y, storage), true);
  assert.deepEqual(loadComparison(a, storage), x);
  assert.deepEqual(loadComparison(b, storage), y);
  assert.deepEqual(loadComparison({ ...a, revision: a.revision + 1 }, storage), emptyComparison());
  assert.equal(persistComparison(a, emptyComparison(), storage), true);
  assert.equal(storage.getItem(comparisonDraftKey(a)), null);
  assert.deepEqual(loadComparison(b, storage), y);
});

test('storage errors do not erase or mark current input as saved', () => {
  const storage = {
    getItem(): never { throw new Error('denied'); },
    setItem(): never { throw new Error('quota'); },
    removeItem(): never { throw new Error('denied'); },
  };
  const task = { id: 'temporary', revision: 1 };
  const current = emptyComparison();
  current.answers.a1 = '  ';
  assert.equal(filledFields(current.answers), 0);
  current.answers.a1 = 'Набор вручную';
  assert.equal(persistComparison(task, current, storage), false);
  assert.equal(current.answers.a1, 'Набор вручную');
  assert.deepEqual(loadComparison(task, storage), emptyComparison());
});
