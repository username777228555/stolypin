import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createEmptyCard, Rating, State } from 'ts-fsrs';
import { schedulerFor } from './srs-scheduler';
import { introducedCards, remainingNewCards, reviewRetention } from './srs-policy';

test('daily limits preserve local settings including zero and never reserve a negative number', () => {
  assert.deepEqual([undefined, 0, 10, 20, 30, 50].map((n) => remainingNewCards(n, 9)), [11, 0, 1, 11, 21, 41]);
  assert.equal(remainingNewCards(10, 11), 0);
});

test('missing and non-finite legacy values have safe counters', () => {
  assert.deepEqual([undefined, -7, Infinity, NaN, 9.9].map(introducedCards), [0, 0, 0, 0, 9]);
  assert.equal(remainingNewCards(Infinity, 15), 5);
});

test('legacy settings keep .90; a .85 review stretches the next interval without mutating the old due date', () => {
  assert.deepEqual([undefined, null, '0.85', 0.87, 0.90, 0.85].map(reviewRetention), [.90, .90, .90, .90, .90, .85]);
  assert.equal(schedulerFor(), schedulerFor(.90));
  const now = new Date('2026-02-20T14:00:00Z');
  const current = {
    ...createEmptyCard(now), state: State.Review,
    last_review: new Date('2026-02-01T14:00:00Z'), stability: 18, difficulty: 4, reps: 6, scheduled_days: 19,
  };
  const existing = structuredClone(current);
  const calm = schedulerFor(.85).next(current, now, Rating.Good).card;
  const olympiad = schedulerFor(.90).next(current, now, Rating.Good).card;
  assert.ok(calm.due > olympiad.due, JSON.stringify({ calm, olympiad }));
  assert.deepEqual(current, existing);
  assert.notEqual(schedulerFor(.85), schedulerFor(.90));
});
