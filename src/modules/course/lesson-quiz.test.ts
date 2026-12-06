import test from 'node:test';
import assert from 'node:assert/strict';
import type { LessonItem, PersonItem } from '$lib/core/content/schema';
import { mulberry32 } from '$lib/core/utils/random';
import { buildLessonPersonQuestions, lessonPersonIds, redactPersonName } from './lesson-quiz';

const PERSONS: PersonItem[] = [
  {
    id: 'p-milyutin-n',
    name: 'Николай Алексеевич Милютин',
    short: 'Н. А. Милютин',
    periods: ['c19'],
    role: 'Государственный деятель, главный разработчик крестьянской реформы',
    importance: 3,
    summary: 'Николай Милютин руководил работой Редакционных комиссий и отстаивал наделение крестьян землёй.',
    hints: ['Брат военного министра.', 'Возглавлял хозяйственное отделение Редакционных комиссий 1859–1860 гг.'],
  },
  {
    id: 'p-milyutin-d',
    name: 'Дмитрий Алексеевич Милютин',
    short: 'Д. А. Милютин',
    periods: ['c19'],
    role: 'Военный министр, автор военной реформы 1874 года',
    importance: 3,
    summary: 'Дмитрий Милютин заменил рекрутскую повинность всесословной воинской повинностью.',
    hints: ['Участвовал в пленении Шамиля.', 'Провёл реформу военных округов и ввёл всесословную воинскую повинность.'],
  },
  {
    id: 'p-rostovtsev',
    name: 'Яков Иванович Ростовцев',
    short: 'Я. И. Ростовцев',
    periods: ['c19'],
    role: 'Председатель Редакционных комиссий по отмене крепостного права',
    importance: 2,
    summary: 'Яков Ростовцев возглавлял Редакционные комиссии в 1859–1860 годах и сумел объединить либеральную бюрократию.',
  },
  {
    id: 'p-reutern',
    name: 'Михаил Христофорович Рейтерн',
    short: 'М. Х. Рейтерн',
    periods: ['c19'],
    role: 'Министр финансов Александра II, автор бюджетной реформы',
    importance: 2,
    summary: 'Рейтерн ввёл гласность бюджета, единство кассы и акцизную систему.',
  },
  {
    id: 'p-gorchakov',
    name: 'Александр Михайлович Горчаков',
    short: 'А. М. Горчаков',
    periods: ['c19'],
    role: 'Министр иностранных дел и канцлер Российской империи',
    importance: 3,
    summary: 'Горчаков добился отмены нейтрализации Чёрного моря в 1871 году.',
  },
];

const LESSON: LessonItem = {
  id: 'l-c19-reformy',
  title: 'Великие реформы',
  period: 'c19',
  order: 10,
  goals: ['Понять ход реформ'],
  sections: [
    {
      title: 'Реформы',
      text: 'Военную реформу провёл [[p-milyutin-d|Д. А. Милютин]], а финансами руководил [[p-reutern|М. Х. Рейтерн]].',
    },
  ],
  summary: ['Итог'],
  entities: ['p-milyutin-n', 'p-rostovtsev', 'e-1864'],
  quiz: [
    {
      type: 'single',
      prompt: 'Кто возглавил Редакционные комиссии после смерти Ростовцева?',
      options: ['В. Н. Панин', 'А. М. Горчаков', 'П. А. Шувалов', 'М. М. Сперанский'],
      answer: 0,
    },
  ],
};

test('lessonPersonIds collects personalities from both entities and section links', () => {
  const ids = lessonPersonIds(LESSON);
  assert.deepEqual(ids.sort(), ['p-milyutin-d', 'p-milyutin-n', 'p-reutern', 'p-rostovtsev']);
});

test('redactPersonName removes surname/name from clues so answer is not leaked', () => {
  const redacted = redactPersonName(PERSONS[0]!.summary, PERSONS[0]!);
  assert.doesNotMatch(redacted, /Милютин/i);
  assert.match(redacted, /\[\…\]/);
});

test('buildLessonPersonQuestions generates personality single-choice and match questions with valid answers', () => {
  const qs = buildLessonPersonQuestions(LESSON, PERSONS, { maxCount: 3, rng: mulberry32(42) });
  assert.equal(qs.length, 3);
  const singles = qs.filter((q) => q.type === 'single');
  const matches = qs.filter((q) => q.type === 'match');
  assert.equal(singles.length, 2);
  assert.equal(matches.length, 1);

  for (const s of singles) {
    assert.equal(s.skill, 'persons');
    assert.equal(s.options.length, 4);
    assert.ok(s.answer >= 0 && s.answer < 4);
    assert.ok(s.excerpt && s.excerpt.length >= 15);
  }
  assert.ok(matches[0]!.pairs.length >= 3);
});
