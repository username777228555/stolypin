import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Question } from '$lib/core/content/schema';
import { asMistakeEntry, knownQuestion, mistakeFocus, mistakeFocusCounts, parseMistakeFocus, selectMistakeRound, type MistakeEntry } from './mistake-round';

const year = (prompt: string): Question => ({ type: 'year', prompt, answer: 1812 });
const sequence: Question = { type: 'order', prompt: 'Расположите по порядку', items: ['Первое', 'Второе', 'Третье'] };
const cause = { type: 'open', prompt: 'Объясните причины', answer: 'Пример', criteria: ['Названа причина: пример'] } satisfies Question;
const effect: Question = { type: 'open', prompt: 'Объясните последствия', answer: 'Пример', criteria: ['Названо последствие: пример'] };
const ambiguous: Question & { skill?: string } = { type: 'open', prompt: 'Рассмотрите текст', answer: 'Пример', criteria: ['Определён жанр'], skill: 'analysis' };
const row = (q: Question, due: number, check = false): MistakeEntry => ({ q, due, check, step: 0 });

test('scheduled only uses actually due questions, oldest first; a tied mistake precedes a check', () => {
  const oldest = year('Самый ранний срок');
  const same = year('Такой же срок проверки');
  const late = year('Позднее');
  const pending = year('Будет завтра');
  const entries = [row(late, 4), row(same, 3, true), row(pending, 9), row(oldest, 3), row(late, 5)];
  const before = entries.slice();
  assert.deepEqual(selectMistakeRound(entries, { practice: false, now: 5, limit: 6 }), [oldest, same, late]);
  assert.deepEqual(entries, before);
  assert.deepEqual(selectMistakeRound(entries, { practice: false, now: 2, limit: 6 }), []);
});

test('read-only set excludes checks, prioritizes due rows and never mixes in other focus areas', () => {
  const earlier = year('Дату уже пора');
  const later = year('Дату повторим позднее');
  const entries = [row(later, 500), row(cause, 50), row(sequence, 200), row(earlier, 1),
    row(ambiguous, 10), row(year('Проверка не участвует'), 0, true), row(earlier, 600), row(effect, 60)];
  assert.deepEqual(selectMistakeRound(entries, { practice: true, now: 24, limit: 2 }), [earlier, ambiguous]);
  assert.deepEqual(selectMistakeRound(entries, { practice: true, focus: 'dates', now: 24, limit: 6 }), [earlier, later]);
  assert.deepEqual(selectMistakeRound(entries, { practice: true, focus: 'causes', now: 24, limit: 6 }), [cause, effect]);
  assert.deepEqual(selectMistakeRound(entries, { practice: true, focus: 'order', now: 24, limit: 6 }), [sequence]);
  assert.deepEqual(mistakeFocusCounts(entries), { dates: 2, order: 1, causes: 2 });
});

test('focus needs a direct playable key, not an open format, a word in the prompt or a generic skill', () => {
  assert.equal(mistakeFocus(ambiguous), undefined);
  assert.equal(mistakeFocus({ ...ambiguous, prompt: 'Причины бывают разные' }), undefined);
  assert.equal(mistakeFocus({ ...cause, criteria: ['Упомянуты причины'] }), undefined);
  assert.deepEqual([parseMistakeFocus('dates'), parseMistakeFocus('timeline'), parseMistakeFocus(null)], ['dates', undefined, undefined]);
});

test('malformed rows do not become playable; preserving the original row keeps generated metadata', () => {
  const generated = { ...cause, entity: 'e-example', period: 'c18', skill: 'analysis' };
  const entry = row(generated, 120);
  assert.equal(asMistakeEntry(entry), entry);
  assert.equal(asMistakeEntry({ step: 0, due: 0, q: null }), null);
  assert.equal(asMistakeEntry({ ...entry, due: 'soon' }), null);
  assert.equal(asMistakeEntry({ ...entry, step: -1 }), null);
  assert.equal(asMistakeEntry(null), null);
  assert.equal(knownQuestion({ ...year('Проба'), answer: '1812' }), false);
  assert.equal(knownQuestion({ ...year('Проба'), period: 10 }), false);
});
