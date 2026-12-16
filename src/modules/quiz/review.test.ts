/** Regression cases for the quiz results view: unattempted ≠ wrong, guessed ≠ partial credit. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerKey, reviewState } from './review';

test('review distinguishes a guess from an earned half point and a timeout from zero', () => {
  assert.equal(reviewState(undefined), 'skipped');
  assert.equal(reviewState(0), 'wrong');
  assert.equal(reviewState(0.5), 'partial');
  assert.equal(reviewState(0.5, true), 'guessed');
  assert.equal(reviewState(0.998), 'partial');
  assert.equal(reviewState(0.999), 'correct');
  assert.equal(reviewState(1), 'correct');
});

test('read the answer from each of the nine question formats even without an explanation', () => {
  const prompt = '?';
  assert.equal(answerKey({ type: 'single', prompt, options: ['А', 'Б'], answer: 1 }), 'Б');
  assert.equal(answerKey({ type: 'multiple', prompt, options: ['А', 'Б', 'В'], answers: [0, 2] }), 'А\nВ');
  assert.equal(answerKey({ type: 'year', prompt, answer: 1861 }), '1861');
  assert.equal(answerKey({ type: 'year', prompt, answer: 900, tolerance: 3 }), 'ок. 900');
  assert.equal(answerKey({ type: 'text', prompt, answers: ['III отделение', 'третье отделение'] }), 'III отделение');
  assert.equal(answerKey({ type: 'hints', prompt, hints: ['А', 'Б'], answers: ['Витте'] }), 'Витте');
  assert.equal(answerKey({ type: 'order', prompt, items: ['А', 'Б', 'В'] }), '1. А\n2. Б\n3. В');
  assert.equal(answerKey({ type: 'match', prompt, pairs: [['А', '1'], ['Б', '2']] }), 'А — 1\nБ — 2');
  assert.equal(answerKey({ type: 'errors', prompt, segments: [
    { text: 'Текст' }, { text: ' А ', wrong: true, fix: 'Б' }, { text: 'В', wrong: true },
  ] }), '«А» → Б\n«В»');
  assert.equal(answerKey({ type: 'open', prompt, answer: 'Тезис.\nФакт.', criteria: ['Назван факт.'] }), 'Тезис.\nФакт.');
});
