import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { skillLoss } from './skill-loss';

test('loss uses the existing equal-item practice scale; awarded partials and guesses are not whole losses', () => {
  const loss = skillLoss([
    { type: 'year', points: 10 }, { type: 'text', skill: 'terms', points: 15 },
    { type: 'open', points: 6 }, { type: 'order', points: 8 },
    { type: 'single', skill: 'persons' }, { type: 'year' },
  ], [0.5, 0, 0.25, 1, undefined, 1]);
  assert.deepEqual(loss.rows, [
    { skill: 'terms', lost: 1, possible: 1 },
    { skill: 'dates', lost: 0.5, possible: 2 },
  ]);
  assert.equal(loss.untagged, 0.75);
  assert.equal(loss.unanswered, 1);
  assert.equal(loss.openSelfChecked, 1);
  assert.equal(loss.total, 3.25);
});

test('missing scores and format-only labels do not imply a weak skill', () => {
  const loss = skillLoss([{ type: 'order' }, { type: 'open', skill: 'analysis' }, { type: 'match' }], [0, undefined, 0]);
  assert.deepEqual(loss.rows, []);
  assert.equal(loss.untagged, 2);
  assert.equal(loss.unanswered, 1);
  assert.equal(loss.openSelfChecked, 0);
});
