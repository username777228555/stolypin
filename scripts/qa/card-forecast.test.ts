/** Run with node --import tsx --test scripts/qa/card-forecast.test.ts. No IndexedDB required. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardForecast } from '../../src/core/card-forecast.ts';

const midnight = new Date(2026, 11, 16).getTime();
const day = 86_400_000;

test('practice and reminders agree at midnight, including overdue and duplicate reviews', () => {
  const rows = [day, -day, 0, 3 * day, day - 1, day, 2 * day - 1, 6 * day]
    .map((offset) => ({ due: midnight + offset }));
  assert.deepEqual(cardForecast(rows, midnight, 3, 'daily'), [3, 3, 0]);
  assert.deepEqual(cardForecast(rows, midnight, 3, 'cumulative'), [3, 6, 6]);
});

test('empty decks and empty forecasts keep the requested length', () => {
  for (const mode of ['daily', 'cumulative'] as const) {
    assert.deepEqual(cardForecast([], midnight, 2, mode), [0, 0]);
    assert.deepEqual(cardForecast([{ due: midnight }], midnight, 0, mode), []);
  }
});

test('each reminder counts all reviews strictly before the next day', () => {
  const rows = Array.from({ length: 1_000 }, (_, i) => ({ due: midnight + ((i * 17) % 103 - 23) * day / 4 }));
  for (const days of [1, 7, 15]) {
    const expected = Array.from({ length: days }, (_, i) =>
      rows.filter(({ due }) => due < midnight + (i + 1) * day).length,
    );
    assert.deepEqual(cardForecast(rows, midnight, days, 'cumulative'), expected);
    assert.deepEqual(cardForecast(rows, midnight, days, 'daily'), expected.map((n, i) => n - (expected[i - 1] ?? 0)));
  }
});
