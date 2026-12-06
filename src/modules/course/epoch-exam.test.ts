import test from 'node:test';
import assert from 'node:assert/strict';
import type { LessonItem, QuizItem } from '$lib/core/content/schema';
import type { GeneratedQuestion } from '$lib/core/content/questions';
import { mulberry32 } from '$lib/core/utils/random';
import { buildEpochExam, extractEpochLessonPrompts, normalizePrompt } from './epoch-exam';
import type { DocumentProject } from './projects';

const LESSONS: LessonItem[] = [
  {
    id: 'l-c19-1',
    title: 'Реформы',
    period: 'c19',
    order: 1,
    goals: ['Цель'],
    sections: [
      {
        title: 'Р1',
        text: 'Текст',
        check: [
          { type: 'single', prompt: 'Когда создали Государственный совет?', options: ['1810', '1802', '1812', '1825'], answer: 0 },
        ],
      },
    ],
    summary: ['Итог'],
    entities: ['e-1810'],
    quiz: [
      { type: 'single', prompt: 'Кто составил «Введение к уложению государственных законов»?', options: ['Сперанский', 'Аракчеев', 'Карамзин', 'Киселёв'], answer: 0 },
    ],
  },
];

const PACK_QUIZZES: QuizItem[] = [
  {
    id: 'q-c19-pack',
    title: 'XIX век',
    period: 'c19',
    questions: [
      // Duplicate of lesson quiz (with slightly different punctuation/case) — MUST be excluded!
      { type: 'single', prompt: 'Кто составил Введение к уложению государственных законов', options: ['Сперанский', 'Аракчеев', 'Карамзин', 'Киселёв'], answer: 0 },
      // Fresh pack question — MUST be eligible!
      { type: 'single', prompt: 'Какой договор завершил русско-шведскую войну 1808–1809 годов?', options: ['Фридрихсгамский', 'Тильзитский', 'Бухарестский', 'Гюлистанский'], answer: 0 },
    ],
  },
];

const GENERATED: GeneratedQuestion[] = [
  // Already seen entity — should be deprioritized behind unseen entities
  { type: 'year', prompt: 'Укажите год: «Учреждение министерств»', answer: 1802, entity: 'e-seen', period: 'c19', skill: 'dates' },
  // Unseen fresh entities
  { type: 'year', prompt: 'Укажите год: «Указ о вольных хлебопашцах»', answer: 1803, entity: 'e-fresh-1', period: 'c19', skill: 'dates' },
  { type: 'year', prompt: 'Укажите год: «Бухарестский мир»', answer: 1812, entity: 'e-fresh-2', period: 'c19', skill: 'dates' },
  // Duplicate of section check — MUST be excluded!
  { type: 'single', prompt: 'Когда создали Государственный совет?', options: ['1810', '1802', '1812', '1825'], answer: 0, entity: 'e-1810', period: 'c19' },
];

const DOCS: DocumentProject[] = [
  {
    id: 'doc-solved',
    lessonId: 'l-c19-1',
    lessonTitle: 'Реформы',
    lessonOrder: 1,
    period: 'c19',
    sectionIndex: 0,
    sectionTitle: 'Р1',
    title: 'Решённый документ',
    genre: 'law',
    excerpt: 'Текст 1',
    clues: [],
    questions: [],
  },
  {
    id: 'doc-fresh',
    lessonId: 'l-c19-1',
    lessonTitle: 'Реформы',
    lessonOrder: 1,
    period: 'c19',
    sectionIndex: 0,
    sectionTitle: 'Р1',
    title: 'Свежий документ',
    genre: 'office',
    excerpt: 'Текст 2',
    clues: [],
    questions: [],
  },
];

test('extractEpochLessonPrompts normalizes all lesson quiz and section check prompts', () => {
  const prompts = extractEpochLessonPrompts(LESSONS, 'c19');
  assert.equal(prompts.has(normalizePrompt('Когда создали Государственный совет?')), true);
  assert.equal(prompts.has(normalizePrompt('Кто составил «Введение к уложению государственных законов»?')), true);
});

test('buildEpochExam guarantees zero repetition with lesson quizzes and prioritizes unseen entities & unsolved docs', () => {
  const exam = buildEpochExam({
    periodId: 'c19',
    lessons: LESSONS,
    packQuizzes: PACK_QUIZZES,
    generatedPool: GENERATED,
    seenEntityIds: new Set(['e-seen']),
    documents: DOCS,
    solvedDocIds: new Set(['doc-solved']),
    count: 3,
    rng: mulberry32(7),
  });

  // Never includes the lesson quiz duplicate or section check duplicate!
  const prompts = exam.questions.map((q) => normalizePrompt(q.prompt));
  assert.equal(prompts.includes(normalizePrompt('Когда создали Государственный совет?')), false);
  assert.equal(prompts.includes(normalizePrompt('Кто составил «Введение к уложению государственных законов»?')), false);

  // Should fill all 3 slots strictly with unseen fresh questions (not e-seen!)
  assert.equal(exam.questions.length, 3);
  assert.equal(exam.questions.some((q) => 'entity' in q && q.entity === 'e-seen'), false);

  // Should pick the unsolved blind document first (and 2nd distinct doc when docCount=2)!
  assert.equal(exam.document?.id, 'doc-fresh');
  assert.equal(exam.documents.length, 2);
  assert.equal(exam.documents[0]?.id, 'doc-fresh');
});
