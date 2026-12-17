import test from 'node:test';
import assert from 'node:assert/strict';
import { ORAL_FORMAT } from './topics';
import { emptyOralDraft, hasOralDraft, loadOralDraft, oralDraftKey, saveOralDraft } from './draft';
import { decodeOralTiming, readOralTiming } from './timing';

const minute = 60_000;

test('minute limits belong to distinct preparation and a single speech plus answers window', () => {
  const prep = 100_000;
  const round = prep + 60 * minute;
  assert.deepEqual(readOralTiming(undefined, prep), { preparation: undefined, speech: undefined, round: undefined });
  assert.deepEqual(readOralTiming({ preparationAt: prep }, prep), {
    preparation: ORAL_FORMAT.preparationMinutes * minute, speech: undefined, round: undefined,
  });
  assert.equal(readOralTiming({ preparationAt: prep }, prep + 59 * minute).preparation, minute);
  assert.equal(readOralTiming({ preparationAt: prep }, prep + 60 * minute).preparation, 0);
  assert.deepEqual(readOralTiming({ preparationAt: prep, roundAt: round }, round + 3 * minute), {
    preparation: 0, speech: 2 * minute, round: 7 * minute,
  });
  assert.deepEqual(readOralTiming({ preparationAt: prep, roundAt: round }, round + 5 * minute), {
    preparation: 0, speech: 0, round: 5 * minute,
  });
  assert.deepEqual(readOralTiming({ preparationAt: prep, roundAt: round }, round + 10 * minute), {
    preparation: 0, speech: 0, round: 0,
  });
});

test('early speech and early answers obey the same captured absolute epoch', () => {
  const prep = 55_000;
  const round = prep + 2 * minute;
  const clock = { preparationAt: prep, roundAt: round };
  assert.equal(readOralTiming(clock, round).preparation, 58 * minute);
  assert.equal(readOralTiming(clock, round - 45_000).round, 10 * minute);
  assert.equal(readOralTiming(clock, round + minute).round, 9 * minute);
  assert.equal(readOralTiming(clock, round + 9 * minute).round, minute);
});

test('saved malformed timestamps do not create a started phase', () => {
  assert.equal(decodeOralTiming({ preparationAt: '100', roundAt: 200 }), undefined);
  assert.equal(decodeOralTiming({ preparationAt: -1 }), undefined);
  assert.deepEqual(decodeOralTiming({ preparationAt: 30, roundAt: 20 }), { preparationAt: 30 });
  assert.deepEqual(decodeOralTiming({ preparationAt: 30, roundAt: 50 }), { preparationAt: 30, roundAt: 50 });
});

test('timed draft keeps absolute clock across re-open and never changes the untimed draft', () => {
  const values = new Map<string, string>();
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  const normal = { id: 'm', revision: 1 };
  const timed = { ...normal, timed: true };
  const plain = emptyOralDraft();
  const clocked = emptyOralDraft();
  plain.fields.notes = 'без времени';
  clocked.timing = { preparationAt: 12345 };
  assert.ok(hasOralDraft(clocked));
  assert.notEqual(oralDraftKey(timed), oralDraftKey(normal));
  assert.ok(saveOralDraft(normal, plain, store));
  assert.ok(saveOralDraft(timed, clocked, store));
  const reopened = loadOralDraft(timed, store);
  assert.deepEqual(reopened, clocked);
  assert.equal(readOralTiming(reopened.timing, 12345 + 61 * minute).preparation, 0);
  assert.deepEqual(loadOralDraft(normal, store), plain);
  assert.ok(saveOralDraft(timed, emptyOralDraft(), store));
  assert.deepEqual(loadOralDraft(normal, store), plain);
});
