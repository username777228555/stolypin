import test from 'node:test';
import assert from 'node:assert/strict';
import { LessonBlockSchema } from '../../../core/content/schema';

const comparison = {
  type: 'source-compare',
  title: 'Документ и исполнение',
  question: 'Укажите, какое из двух утверждений можно подтвердить.',
  sources: [
    { label: 'Первый документ', excerpt: 'Стороны согласились представить отчёт.' },
    { label: 'Второй документ', excerpt: 'Поступление отчёта не подтверждено.' },
  ],
  facts: 'Первый документ устанавливает обязанность, второй не подтверждает её исполнение.',
  bias: 'Назвать буквальную улику и её ограничение.',
} as const;

test('legacy source comparisons retain their original presentation flag shape', () => {
  const block = LessonBlockSchema.parse(comparison);
  assert.deepEqual(block, comparison);
  assert.equal(Object.hasOwn(block, 'practice'), false);
});

test('short source practice is opt-in and does not accept a grading or saving field', () => {
  assert.deepEqual(LessonBlockSchema.parse({ ...comparison, practice: true }), { ...comparison, practice: true });
  assert.equal(LessonBlockSchema.safeParse({ ...comparison, practice: false }).success, false);
  assert.equal(LessonBlockSchema.safeParse({ ...comparison, practice: true, score: 1 }).success, false);
});
